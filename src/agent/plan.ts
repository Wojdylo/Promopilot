import { z } from "zod";
import { CHANNELS, type ChannelId } from "@/domain/channels";
import type { EventFacts } from "@/domain/fact-check";
import type { ProposedTask } from "@/domain/schemas";
import { eventBrief } from "./event-brief";
import type { Llm } from "./llm";
import { generateStructured } from "./structured";
import { SYSTEM_PROMPT } from "./system-prompt";

export interface PlanProposal {
  slogans: string[];
  keyMessages: string[];
  tasks: ProposedTask[];
  attempts: number;
}

interface PlanOptions {
  llm: Llm;
  model: string;
  event: EventFacts;
  channels: ChannelId[];
  /** Dozwolone dni względem wydarzenia, np. od -21 do 3. */
  window: { from: number; to: number };
  /** Zatwierdzone wnioski z poprzednich wydarzeń. */
  lessons?: string[];
  onStep?: (text: string) => void;
}

const nonEmpty = z.string().trim().min(1);

const messagesSchema = z.object({
  hasla: z.array(nonEmpty).length(3),
  komunikaty: z.array(nonEmpty).length(3),
});

/**
 * Układa plan małymi krokami: najpierw hasła, potem działania osobno dla każdego kanału.
 * Model podaje tylko numer dnia. Daty, kolejność i granice pilnuje kod.
 */
export async function generatePlan(options: PlanOptions): Promise<PlanProposal> {
  const { llm, model, event, channels, window, lessons = [], onStep } = options;
  const brief = eventBrief(event);
  const experience = lessons.length
    ? `\n\nWnioski z poprzednich wydarzeń. Zastosuj te, które pasują do tego kanału:\n${lessons.map((lesson) => `- ${lesson}`).join("\n")}`
    : "";

  onStep?.("Wymyślam hasła i kluczowe komunikaty…");
  const messages = await generateStructured(llm, {
    model,
    system: SYSTEM_PROMPT,
    purpose: "plan:hasla",
    temperature: 0.8,
    schema: messagesSchema,
    check: ({ hasla }) =>
      new Set(hasla.map((slogan) => slogan.toLowerCase())).size < 3 ? "Hasła muszą się od siebie różnić." : null,
    prompt: `Wydarzenie:
${brief}

Zadanie:
- "hasla": 3 różne hasła przewodnie kampanii, każde do 8 słów, bez hashtagów i bez daty.
- "komunikaty": 3 kluczowe komunikaty, każdy jednym zdaniem. Każdy mówi, dlaczego warto przyjść.`,
  });

  const tasks: ProposedTask[] = [];
  let attempts = messages.attempts;

  for (const [index, channelId] of channels.entries()) {
    const channel = CHANNELS[channelId];
    onStep?.(`Układam działania: ${channel.label} (${index + 1} z ${channels.length})…`);
    const result = await generateStructured(llm, {
      model,
      system: SYSTEM_PROMPT,
      purpose: `plan:${channelId}`,
      temperature: 0.4,
      schema: tasksSchema(window),
      prompt: `Wydarzenie:
${brief}${experience}

Zadanie: ułóż 2-4 działania promocyjne dla kanału ${channel.label}.
- "dzien": liczba całkowita od ${window.from} do ${window.to}. Ujemna to dni przed wydarzeniem, 0 to dzień wydarzenia, dodatnia to dni po.
- "tytul": do 8 słów, zaczyna się od rzeczownika, np. "Publikacja zapowiedzi".
- "opis": 1-2 zdania, co dokładnie trzeba zrobić.
Typowy rytm dla tego kanału: ${channel.planHint}.${
        window.from > -14 ? "\nCzasu jest mało, więc połącz lub pomiń najwcześniejsze działania." : ""
      }`,
    });
    attempts += result.attempts;
    result.value.dzialania.forEach((action, position) =>
      tasks.push({
        id: `${channelId}-${position + 1}`,
        channel: channelId,
        offset: action.dzien,
        title: action.tytul,
        description: action.opis,
      }),
    );
  }

  tasks.sort((a, b) => a.offset - b.offset);
  return { slogans: messages.value.hasla, keyMessages: messages.value.komunikaty, tasks, attempts };
}

const tasksSchema = (window: { from: number; to: number }) =>
  z.object({
    dzialania: z
      .array(
        z.object({
          // „|| 0” zamienia ujemne zero na zwykłe, żeby schemat JSON był poprawny.
          dzien: z.number().int().min(window.from || 0).max(window.to),
          tytul: nonEmpty,
          opis: nonEmpty,
        }),
      )
      .min(2)
      .max(4),
  });
