import { FakeLlm } from "./fake-llm";
import { OllamaLlm } from "./ollama";

export interface LlmRequest {
  model: string;
  system: string;
  prompt: string;
  /** Schemat JSON, którego model musi się trzymać. */
  schema: object;
  temperature: number;
  /** Do czego służy wywołanie, np. „plan:hasla” albo „post:instagram”. Używa tego atrapa w testach. */
  purpose: string;
  /** Dotychczasowa treść odpowiedzi, wywoływane w trakcie generowania. */
  onText?: (text: string) => void;
}

/** Wspólny interfejs modelu. Reszta aplikacji nie wie, że pod spodem jest Ollama. */
export interface Llm {
  generate(request: LlmRequest): Promise<string>;
}

/** Opis narzędzia w formacie, który rozumie Ollama. */
export interface ToolSpec {
  name: string;
  description: string;
  parameters: object;
}

export interface ToolCall {
  name: string;
  arguments: unknown;
}

export type ChatTurn =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; toolName: string; content: string };

export interface ChatRequest {
  model: string;
  messages: ChatTurn[];
  /** Pusta lista oznacza, że model ma już odpowiedzieć tekstem. */
  tools: ToolSpec[];
  onText?: (text: string) => void;
}

export interface ChatReply {
  content: string;
  toolCalls: ToolCall[];
}

/** Rozmowa z wywoływaniem narzędzi. */
export interface ChatLlm {
  chat(request: ChatRequest): Promise<ChatReply>;
}

export function getLlm(): Llm & ChatLlm {
  return process.env.FAKE_LLM === "1" ? new FakeLlm() : new OllamaLlm(ollamaUrl());
}

export const ollamaUrl = () => process.env.OLLAMA_URL || "http://127.0.0.1:11434";
