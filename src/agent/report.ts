import { z } from "zod";
import type { EventFacts } from "@/domain/fact-check";
import { redactPersonalData } from "@/domain/privacy";
import { eventBrief } from "./event-brief";
import type { Llm } from "./llm";
import { generateStructured } from "./structured";
import { SYSTEM_PROMPT } from "./system-prompt";

const nonEmpty = z.string().trim().min(1);
const reportSchema = z.object({ podsumowanie: nonEmpty, wnioski: z.array(nonEmpty).length(3) });

interface ReportOptions {
  llm: Llm;
  model: string;
  event: EventFacts;
  /** Wyniki policzone przez kod, po jednym w linii. Model ich nie przelicza. */
  facts: string[];
  notes: string;
}

/** Podsumowanie i trzy wnioski. Wszystkie liczby liczy kod, model tylko je opisuje. */
export async function generateReport({ llm, model, event, facts, notes }: ReportOptions) {
  const { value, attempts } = await generateStructured(llm, {
    model,
    system: SYSTEM_PROMPT,
    purpose: "raport",
    temperature: 0.4,
    schema: reportSchema,
    prompt: `Wydarzenie już się odbyło:
${eventBrief(event)}

Wyniki:
${facts.map((fact) => `- ${fact}`).join("\n")}

Uwagi zespołu: ${notes ? redactPersonalData(notes) : "brak"}

Zadanie:
- "podsumowanie": 2-3 zdania o tym, jak poszła promocja w porównaniu z celem. Używaj tylko liczb podanych wyżej.
- "wnioski": dokładnie 3 wnioski na następny raz. Każdy to jedno zdanie z konkretną radą wynikającą z wyników lub uwag. Gdy czegoś nie wiadomo, doradź, co zmierzyć następnym razem.`,
  });
  return { summary: value.podsumowanie, lessons: value.wnioski, attempts };
}
