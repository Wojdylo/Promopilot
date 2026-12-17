import { ModelFormatError, UserFacingError } from "./errors";
import type { ChatLlm, ChatTurn, ToolSpec } from "./llm";

/** Narzędzie gotowe do użycia: opis dla modelu i funkcja, która zwraca wynik jako tekst. */
export interface AgentTool extends ToolSpec {
  /** Komunikat pokazywany na żywo, np. „Sprawdzam zadania…”. */
  status: string;
  run: (args: unknown) => Promise<string>;
}

interface ChatOptions {
  llm: ChatLlm;
  model: string;
  messages: ChatTurn[];
  tools: AgentTool[];
  onStatus?: (text: string) => void;
  onText?: (text: string) => void;
}

/** Po tylu krokach model musi odpowiedzieć, żeby nie kręcił się w kółko. */
const MAX_ROUNDS = 5;

/** Rozmowa z narzędziami: model prosi o dane, kod je podaje, aż powstanie odpowiedź dla człowieka. */
export async function runChat(options: ChatOptions): Promise<{ content: string; attempts: number }> {
  const { llm, model, tools, onStatus, onText } = options;
  const messages = [...options.messages];
  const specs = tools.map(({ name, description, parameters }) => ({ name, description, parameters }));

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const reply = await ask(() => llm.chat({ model, messages, tools: round < MAX_ROUNDS ? specs : [], onText }));
    if (!reply.toolCalls.length || round === MAX_ROUNDS) {
      return { content: reply.content.trim(), attempts: round };
    }
    messages.push({ role: "assistant", content: reply.content, toolCalls: reply.toolCalls });
    for (const call of reply.toolCalls) {
      const tool = tools.find((item) => item.name === call.name);
      if (tool) onStatus?.(tool.status);
      const content = tool ? await runTool(tool, call.arguments) : `Błąd: nie ma narzędzia „${call.name}”.`;
      messages.push({ role: "tool", toolName: call.name, content });
    }
    onStatus?.("Piszę odpowiedź…");
  }
  return { content: "", attempts: MAX_ROUNDS };
}

async function ask<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ModelFormatError) {
      throw new UserFacingError("Model urwał odpowiedź. Zadaj pytanie jeszcze raz, najlepiej krócej.");
    }
    throw error;
  }
}

/** Zrozumiały błąd wraca do modelu, żeby mógł poprawić argumenty albo dopytać użytkownika. */
async function runTool(tool: AgentTool, args: unknown): Promise<string> {
  try {
    return await tool.run(args);
  } catch (error) {
    if (error instanceof UserFacingError) return `Błąd: ${error.message}`;
    throw error;
  }
}
