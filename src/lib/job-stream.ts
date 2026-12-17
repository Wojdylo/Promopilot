import { GENERIC_ERROR, UserFacingError, toUserMessage } from "@/agent/errors";
import { generationQueue } from "@/agent/queue";

/** Zdarzenia wysyłane do przeglądarki w trakcie generowania, po jednym obiekcie JSON w linii. */
export type JobEvent =
  | { type: "queue"; position: number }
  | { type: "status"; text: string }
  | { type: "partial"; content: string }
  | { type: "done" }
  | { type: "error"; message: string };

interface StreamOptions {
  key: string;
  eventId: string;
  memberId: string;
  work: (send: (event: JobEvent) => void) => Promise<unknown>;
}

/**
 * Uruchamia pracę w kolejce i przesyła postęp.
 * Zamknięcie strony jej nie przerywa: telefon może się zablokować, a wynik i tak trafi do bazy.
 */
export function streamJob({ key, eventId, memberId, work }: StreamOptions): Response {
  const encoder = new TextEncoder();
  let open = true;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: JobEvent) => {
        if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        await generationQueue.run(
          { key, eventId, memberId, onPosition: (position) => send({ type: "queue", position }) },
          () => work(send),
        );
        send({ type: "done" });
      } catch (error) {
        if (!(error instanceof UserFacingError)) console.error(`Błąd generowania (${key}):`, error);
        send({ type: "error", message: toUserMessage(error) });
      } finally {
        if (open) controller.close();
      }
    },
    cancel() {
      open = false;
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" },
  });
}

/** Odpowiedź dla błędów, które wystąpiły przed startem pracy (np. wygasła sesja). */
export function errorResponse(error: unknown): Response {
  const known = error instanceof UserFacingError;
  if (!known) console.error(error);
  return Response.json({ message: known ? error.message : GENERIC_ERROR }, { status: known ? 400 : 500 });
}
