import { z } from "zod";
import { UserFacingError } from "@/agent/errors";
import { getLlm } from "@/agent/llm";
import { generateReport } from "@/agent/report";
import { db } from "@/lib/db";
import { logActivity } from "./activity";
import { parseChannels } from "./channels";
import { formatDateTime } from "./dates";
import { getEventOrThrow } from "./events";
import { trackGeneration } from "./generations";
import { metricFacts, reportMetrics, unknownNumbers } from "./report-metrics";
import { channelResultSchema, type ReportInput, type ReportText } from "./schemas";
import { getSettings } from "./settings";

/** Tyle ostatnich raportów bierzemy pod uwagę. Więcej zapchałoby kontekst małego modelu. */
const LESSONS_FROM_REPORTS = 3;

const toMinutes = (hours: number | null) => (hours === null ? null : Math.round(hours * 60));
const parseLessons = (value: unknown) => z.array(z.string()).catch([]).parse(value);

/** Raport razem z wyliczonymi wynikami, gotowy do pokazania lub zapisania w PDF. */
export async function getReport(eventId: string) {
  const row = await db.eventReport.findUnique({ where: { eventId }, include: { event: true } });
  if (!row) return null;
  const { event } = row;
  const results = z.array(channelResultSchema).catch([]).parse(row.channelResults);
  const lessons = parseLessons(row.lessons);
  const metrics = reportMetrics(row.attendance, event.targetAttendance, results);
  const facts = metricFacts(metrics, results);
  const sources = [...facts, event.name, event.goal, event.location, event.notes, row.notes, formatDateTime(event.startsAt)];
  return { ...row, results, lessons, metrics, facts, unknown: unknownNumbers([row.summary, ...lessons].join("\n"), sources) };
}

export type Report = NonNullable<Awaited<ReturnType<typeof getReport>>>;

/** Zapisuje wyniki wpisane przez człowieka. Zmiana wyników cofa zatwierdzenie raportu. */
export async function saveReport(eventId: string, input: ReportInput, memberId: string) {
  const event = await getEventOrThrow(eventId);
  if (event.startsAt > new Date()) throw new UserFacingError("Wyniki można wpisać dopiero po wydarzeniu.");
  const channels = parseChannels(event.channels);
  const data = {
    attendance: input.attendance,
    channelResults: input.channelResults.filter((item) => channels.includes(item.channel)),
    notes: input.notes,
    minutesWithout: toMinutes(input.hoursWithout),
    minutesWith: toMinutes(input.hoursWith),
  };
  await db.eventReport.upsert({
    where: { eventId },
    create: { ...data, eventId, lessons: [], createdById: memberId },
    update: { ...data, status: "DRAFT", approvedAt: null },
  });
  await logActivity("Zapisano wyniki wydarzenia", memberId, eventId);
}

/** Model opisuje wyniki i proponuje trzy wnioski. Człowiek może je potem poprawić. */
export async function writeReport(eventId: string, memberId: string) {
  const report = await getReport(eventId);
  if (!report) throw new UserFacingError("Najpierw wpisz wyniki wydarzenia.");
  if (report.status === "APPROVED") throw new UserFacingError("Ten raport jest już zatwierdzony. Najpierw cofnij zatwierdzenie.");
  const { activeModel: model } = await getSettings();
  const { result } = await trackGeneration({ kind: "REPORT", model, eventId, memberId }, () =>
    generateReport({ llm: getLlm(), model, event: report.event, facts: report.facts, notes: report.notes }),
  );
  // Warunek chroni przed nadpisaniem raportu, który ktoś zmienił w trakcie pisania.
  const { count } = await db.eventReport.updateMany({
    where: { id: report.id, status: "DRAFT", updatedAt: report.updatedAt },
    data: { summary: result.summary, lessons: result.lessons, model },
  });
  if (!count) throw new UserFacingError("Ktoś w międzyczasie zmienił ten raport. Odśwież stronę i spróbuj ponownie.");
}

/** Zatwierdza raport w wersji poprawionej przez człowieka. Od teraz wnioski wpływają na nowe plany. */
export async function approveReport(eventId: string, input: ReportText, memberId: string) {
  const { count } = await db.eventReport.updateMany({
    where: { eventId, status: "DRAFT" },
    data: { ...input, status: "APPROVED", approvedAt: new Date() },
  });
  if (!count) throw new UserFacingError("Ten raport jest już zatwierdzony. Odśwież stronę.");
  await logActivity("Zatwierdzono raport po wydarzeniu", memberId, eventId);
}

export async function reopenReport(eventId: string, memberId: string) {
  await db.eventReport.updateMany({ where: { eventId }, data: { status: "DRAFT", approvedAt: null } });
  await logActivity("Cofnięto zatwierdzenie raportu", memberId, eventId);
}

/** Zatwierdzone wnioski z ostatnich wydarzeń, od najnowszych. */
export async function getLessons(eventId?: string): Promise<string[]> {
  const event = eventId ? await db.event.findUnique({ where: { id: eventId } }) : null;
  const reports = await db.eventReport.findMany({
    // Wniosków z danych przykładowych nie mieszamy z prawdziwymi wydarzeniami.
    where: { status: "APPROVED", event: event ? { isDemo: event.isDemo, id: { not: event.id } } : undefined },
    orderBy: { event: { startsAt: "desc" } },
    take: LESSONS_FROM_REPORTS,
  });
  return reports.flatMap((report) => parseLessons(report.lessons));
}
