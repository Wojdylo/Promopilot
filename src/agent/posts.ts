import type { ChannelId } from "@/domain/channels";
import { redactPersonalData } from "@/domain/privacy";
import type { EventFacts } from "@/domain/fact-check";
import { eventBrief } from "./event-brief";
import type { Llm } from "./llm";
import { parsePartialJson } from "./partial-json";
import { POST_FORMATS, stripDetails } from "./post-formats";
import { generateStructured } from "./structured";
import { SYSTEM_PROMPT } from "./system-prompt";

export const REWRITE_ACTIONS = ["REGENERATE", "SHORTER", "FORMAL", "ENERGY"] as const;
export type RewriteAction = (typeof REWRITE_ACTIONS)[number];
export type PostAction = "CREATE" | RewriteAction;

const REWRITE_INSTRUCTIONS: Record<Exclude<RewriteAction, "REGENERATE">, string> = {
  SHORTER: "Skróć treść mniej więcej o połowę. Zostaw najważniejsze informacje.",
  FORMAL: "Zmień ton na bardziej formalny i rzeczowy. Usuń slang i emoji.",
  ENERGY: "Dodaj energii: krótsze zdania, więcej emocji i mocniejsze wezwanie do działania.",
};

/** Ile wzorów stylu i jak długich mieści się bez zapychania kontekstu małego modelu. */
const MAX_SAMPLES = 3;
const MAX_SAMPLE_LENGTH = 600;

interface PostOptions {
  llm: Llm;
  model: string;
  event: EventFacts;
  channel: ChannelId;
  action: PostAction;
  tone: string;
  samples: string[];
  slogan?: string | null;
  keyMessages?: string[];
  /** Obecna treść posta, potrzebna przy przeróbkach. */
  current?: string;
  onPartial?: (content: string) => void;
}

/** Pisze lub przerabia jeden post. Posty powstają pojedynczo, żeby mały model się nie gubił. */
export async function generatePost(options: PostOptions): Promise<{ content: string; attempts: number }> {
  const { llm, model, event, channel, action, onPartial } = options;
  const format = POST_FORMATS[channel];

  const result = await generateStructured(llm, {
    model,
    system: SYSTEM_PROMPT,
    purpose: `post:${channel}`,
    temperature: action === "REGENERATE" ? 0.9 : 0.7,
    schema: format.schema,
    prompt: buildPrompt(options),
    onText: onPartial
      ? (text) => {
          const partial = parsePartialJson(text);
          if (partial && typeof partial === "object") {
            onPartial(format.render(partial as Record<string, unknown>, event));
          }
        }
      : undefined,
  });
  return { content: format.render(result.value, event), attempts: result.attempts };
}

function buildPrompt(options: PostOptions): string {
  const { event, channel, action, tone, samples, slogan, keyMessages, current } = options;
  const sections = [`Wydarzenie:\n${eventBrief(event)}`];

  if (slogan) sections.push(`Hasło przewodnie kampanii: ${slogan}`);
  if (keyMessages?.length) sections.push(`Kluczowe komunikaty:\n${keyMessages.map((m) => `- ${m}`).join("\n")}`);
  if (tone) sections.push(`Ton głosu organizacji: ${redactPersonalData(tone)}`);
  if (samples.length) {
    const examples = samples
      .slice(0, MAX_SAMPLES)
      .map((sample, index) => `Przykład ${index + 1}:\n${redactPersonalData(sample).slice(0, MAX_SAMPLE_LENGTH)}`);
    sections.push(
      `Dawne posty organizacji. Naśladuj ich styl, ale nie przepisuj z nich faktów, dat ani nazw:\n${examples.join("\n\n")}`,
    );
  }

  sections.push(`Zadanie:\n${POST_FORMATS[channel].instruction}`);

  if (current && action !== "CREATE") {
    const text = redactPersonalData(stripDetails(current));
    sections.push(
      action === "REGENERATE"
        ? `Poprzednia wersja się nie spodobała. Napisz wyraźnie inną, z innym początkiem:\n${text}`
        : `Przerób poniższą treść. ${REWRITE_INSTRUCTIONS[action]} Zachowaj wszystkie fakty i nie dodawaj nowych.\n${text}`,
    );
  }
  return sections.join("\n\n");
}
