import { MODELS, modelLabel } from "@/agent/models";
import { db } from "@/lib/db";

const ACTIVE_DAYS = 30;

export interface ModelStats {
  id: string;
  label: string;
  posts: number;
  approved: number;
  unchanged: number;
  avgSeconds: number | null;
  failures: number;
}

/** Statystyki wdrożenia. Dane przykładowe są pominięte, żeby liczby były prawdziwe. */
export async function getStats(now = new Date()) {
  const real = { event: { isDemo: false } };
  const activeSince = new Date(now.getTime() - ACTIVE_DAYS * 24 * 60 * 60_000);
  const [activeMembers, members, events, posts, reports, generations] = await Promise.all([
    db.member.count({ where: { isDemo: false, active: true, lastSeenAt: { gte: activeSince } } }),
    db.member.count({ where: { isDemo: false, active: true } }),
    db.event.count({ where: { isDemo: false } }),
    db.post.findMany({ where: real, include: { versions: { orderBy: { number: "desc" } } } }),
    db.eventReport.findMany({ where: { ...real, minutesWithout: { not: null }, minutesWith: { not: null } } }),
    db.generationLog.findMany({ where: { kind: "POST", OR: [{ eventId: null }, real] } }),
  ]);

  const generated = posts.filter((post) => post.versions.some((version) => version.author === "AI"));
  const approved = generated.filter((post) => post.status === "APPROVED");
  const unchanged = approved.filter((post) => post.approvedUnchanged);

  // Post przypisujemy modelowi, który napisał ostatnią wersję przed ewentualną poprawką człowieka.
  const authorOf = (post: (typeof posts)[number]) => post.versions.find((version) => version.author === "AI")?.model;
  const ids = new Set([...MODELS.map((model) => model.id), ...generated.map(authorOf), ...generations.map((run) => run.model)]);

  const models: ModelStats[] = [...ids]
    .filter((id): id is string => Boolean(id))
    .map((id) => {
      const runs = generations.filter((run) => run.model === id);
      const finished = runs.filter((run) => run.ok);
      const by = (list: typeof posts) => list.filter((post) => authorOf(post) === id).length;
      return {
        id,
        label: modelLabel(id),
        posts: by(generated),
        approved: by(approved),
        unchanged: by(unchanged),
        avgSeconds: finished.length ? finished.reduce((sum, run) => sum + run.durationMs, 0) / finished.length / 1000 : null,
        failures: runs.length - finished.length,
      };
    });

  return {
    activeMembers,
    members,
    events,
    generatedPosts: generated.length,
    approvedPosts: approved.length,
    unchangedPosts: unchanged.length,
    savedMinutes: reports.reduce((sum, report) => sum + report.minutesWithout! - report.minutesWith!, 0),
    surveys: reports.length,
    models,
  };
}

/** Odsetek jako liczba całkowita albo null, gdy nie ma z czego liczyć. */
export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);
