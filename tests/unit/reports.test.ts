import { beforeAll, describe, expect, it } from "vitest";
import { movePeriod, visibleDays } from "@/domain/calendar";
import { fromWarsawInput } from "@/domain/dates";
import { buildIcs } from "@/domain/ics";
import { metricFacts, reportMetrics, unknownNumbers } from "@/domain/report-metrics";
import { approveReport, getLessons, getReport, saveReport, writeReport } from "@/domain/reports";
import type { ChannelResult } from "@/domain/schemas";
import { getStats } from "@/domain/stats";
import { db } from "@/lib/db";
import { plural } from "@/lib/plural";
import { renderReportPdf } from "@/lib/report-pdf";

const result = (channel: ChannelResult["channel"], reach: number | null, engagement: number | null): ChannelResult => ({ channel, reach, engagement });

describe("wyniki", () => {
  it("porównuje cel z wynikiem i układa kanały według reakcji", () => {
    const metrics = reportMetrics(205, 250, [result("instagram", 100, 50), result("tiktok", 90, 80), result("poster", null, null)]);
    expect(metrics.goalPercent).toBe(82);
    expect([metrics.best?.channel, metrics.worst?.channel]).toEqual(["tiktok", "instagram"]);
  });

  it("bez reakcji porównuje zasięg, a z jednym kanałem nie wskazuje najlepszego", () => {
    expect(reportMetrics(10, null, [result("instagram", 5, null), result("email", 9, null)]).best?.channel).toBe("email");
    expect(reportMetrics(10, null, [result("instagram", 5, 1)])).toMatchObject({ best: null, worst: null, goalPercent: null });
  });

  it("wyłapuje liczby, których nie było w wynikach", () => {
    const facts = metricFacts(reportMetrics(1250, 1000, []), []);
    expect(unknownNumbers("Przyszło 1250 osób, czyli 125% celu.", facts)).toEqual([]);
    expect(unknownNumbers("Przyszło 1 250 osób i 37 gości.", facts)).toEqual(["37"]);
  });
});

describe("raport", () => {
  let memberId = "";
  let eventId = "";
  const input = { attendance: 90, channelResults: [result("instagram", 500, 40), result("email", 9, 9)], notes: "", hoursWithout: 5, hoursWith: 1.5 };

  beforeAll(async () => {
    memberId = (await db.member.create({ data: { email: "raport@example.com", name: "Raport" } })).id;
    const event = { name: "Koncert żółwi", location: "Klub", audience: "studenci", goal: "zabawa", targetAttendance: 100, channels: ["instagram"] };
    eventId = (await db.event.create({ data: { ...event, startsAt: fromWarsawInput("2026-01-10", "18:00") } })).id;
  });

  it("wymaga wyników, a wnioski udostępnia dopiero po zatwierdzeniu", async () => {
    await expect(writeReport(eventId, memberId)).rejects.toThrow("Najpierw wpisz wyniki");
    await saveReport(eventId, input, memberId);
    await writeReport(eventId, memberId);
    const draft = (await getReport(eventId))!;
    expect(draft.lessons).toHaveLength(3);
    expect(draft.results).toHaveLength(1); // kanał spoza wydarzenia jest pomijany
    expect(await getLessons()).toEqual([]);

    await approveReport(eventId, { summary: "Poprawione", lessons: ["a", "b", "c"] }, memberId);
    expect(await getLessons()).toEqual(["a", "b", "c"]);
    await expect(writeReport(eventId, memberId)).rejects.toThrow("już zatwierdzony");
    expect((await getStats()).savedMinutes).toBe(210);

    await saveReport(eventId, input, memberId);
    expect(await getLessons()).toEqual([]);
  });

  it("zapisuje się jako PDF", async () => {
    const pdf = await renderReportPdf((await getReport(eventId))!);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
  });
});

describe("kalendarz", () => {
  it("pokazuje pełne tygodnie miesiąca", () => {
    const days = visibleDays("miesiac", "2027-05-14");
    expect([days[0], days.at(-1), days.length]).toEqual(["2027-04-26", "2027-06-06", 42]);
    expect(visibleDays("tydzien", "2027-05-16")).toEqual(expect.arrayContaining(["2027-05-10", "2027-05-16"]));
    expect(visibleDays("miesiac", "2027-02-10")).toHaveLength(28);
  });

  it("przechodzi między miesiącami bez gubienia krótkich", () => {
    expect(movePeriod("miesiac", "2027-01-31", 1)).toBe("2027-02-01");
    expect(movePeriod("tydzien", "2027-01-01", -1)).toBe("2026-12-25");
  });

  it("eksportuje poprawny plik .ics", () => {
    const at = fromWarsawInput("2027-05-14", "19:00");
    const ics = buildIcs(
      [{ id: "1", name: "Koncert, finał", startsAt: at, location: "Klub; plac" }],
      [{
        id: "2", title: "Bardzo długi tytuł zadania, który na pewno nie zmieści się w jednej linii żółtego pliku", description: "a\nb",
        channel: "instagram", status: "TODO", dueAt: at, event: { name: "Koncert" }, assignee: null,
      }],
      at,
    );
    expect(ics).toContain("DTSTART:20270514T170000Z");
    expect(ics).toContain("SUMMARY:Koncert\\, finał");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270514\r\nDTEND;VALUE=DATE:20270515");
    expect(ics.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, "")).toContain("jednej linii żółtego pliku");
  });
});

it("odmienia rzeczowniki przez liczby", () => {
  const count = (value: number) => plural(value, "zadanie", "zadania", "zadań");
  expect([1, 3, 5, 12, 22, 112].map(count)).toEqual(["1 zadanie", "3 zadania", "5 zadań", "12 zadań", "22 zadania", "112 zadań"]);
});
