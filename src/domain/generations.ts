import { UserFacingError } from "@/agent/errors";
import { db } from "@/lib/db";

interface GenerationMeta {
  kind: "PLAN" | "POST" | "REPORT" | "CHAT";
  model: string;
  eventId: string | null;
  memberId: string;
}

/** Mierzy czas pracy modelu i zapisuje wynik, także nieudany. Z tego powstanie porównanie modeli. */
export async function trackGeneration<T extends { attempts: number }>(meta: GenerationMeta, work: () => Promise<T>) {
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);
  try {
    const result = await work();
    const durationMs = elapsed();
    await db.generationLog.create({ data: { ...meta, ok: true, attempts: result.attempts, durationMs } });
    return { result, durationMs };
  } catch (error) {
    const message = error instanceof UserFacingError ? error.message : String(error).slice(0, 300);
    await db.generationLog.create({ data: { ...meta, ok: false, attempts: 0, durationMs: elapsed(), error: message } });
    throw error;
  }
}
