"use client";

import { useCallback, useState } from "react";
import type { JobEvent } from "@/lib/job-stream";

export interface JobState {
  running: boolean;
  status: string;
  partial: string;
}

const IDLE: JobState = { running: false, status: "", partial: "" };
const CONNECTION_ERROR = "Połączenie zostało przerwane. Jeśli treść powstawała, pojawi się po odświeżeniu strony.";

/** Uruchamia generowanie i na bieżąco odbiera jego postęp. */
export function useJob() {
  const [state, setState] = useState<JobState>(IDLE);

  /** Zwraca null po sukcesie albo komunikat błędu. */
  const run = useCallback(async (url: string, body?: object): Promise<string | null> => {
    setState({ running: true, status: "Łączę się z modelem…", partial: "" });
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        return data?.message ?? CONNECTION_ERROR;
      }
      return await readEvents(response.body, (event) => {
        if (event.type === "queue") {
          const text = event.position ? `Czekam w kolejce, miejsce: ${event.position + 1}` : "Uruchamiam model…";
          setState((previous) => ({ ...previous, status: text }));
        }
        if (event.type === "status") setState((previous) => ({ ...previous, status: event.text }));
        if (event.type === "partial") setState((previous) => ({ ...previous, partial: event.content }));
      });
    } catch {
      return CONNECTION_ERROR;
    } finally {
      setState(IDLE);
    }
  }, []);

  return { ...state, run };
}

async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: JobEvent) => void): Promise<string | null> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return CONNECTION_ERROR;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line) as JobEvent;
      if (event.type === "done") return null;
      if (event.type === "error") return event.message;
      onEvent(event);
    }
  }
}
