import { ModelFormatError, ModelUnavailableError } from "./errors";
import type { ChatLlm, ChatReply, ChatRequest, ChatTurn, Llm, LlmRequest, ToolCall } from "./llm";
import { ATTEMPT_TIMEOUT_MS, CONTEXT_TOKENS, KEEP_ALIVE, modelLabel } from "./models";

interface OllamaToolCall {
  function?: { name?: string; arguments?: unknown };
}

interface OllamaChunk {
  message?: { content?: string; tool_calls?: OllamaToolCall[] };
  done?: boolean;
  done_reason?: string;
  error?: string;
}

/** Klient lokalnej Ollamy (POST /api/chat ze strumieniem). */
export class OllamaLlm implements Llm, ChatLlm {
  constructor(private readonly baseUrl: string) {}

  /** Pojedyncza odpowiedź z wymuszonym schematem JSON. */
  async generate(request: LlmRequest): Promise<string> {
    const { content } = await this.send(
      {
        model: request.model,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.prompt },
        ],
        format: request.schema,
        options: { temperature: request.temperature, num_ctx: CONTEXT_TOKENS, num_predict: 1500 },
      },
      request.onText,
    );
    return content;
  }

  /** Kolejny krok rozmowy: model odpowiada tekstem albo prosi o użycie narzędzi. */
  async chat(request: ChatRequest): Promise<ChatReply> {
    const reply = await this.send(
      {
        model: request.model,
        messages: request.messages.map(toOllamaMessage),
        ...(request.tools.length && { tools: request.tools.map((tool) => ({ type: "function", function: tool })) }),
        options: { temperature: 0.3, num_ctx: CONTEXT_TOKENS, num_predict: 900 },
      },
      // Surowego zapisu wywołania narzędzia nie pokazujemy użytkownikowi.
      (text) => !text.trimStart().startsWith("<") && request.onText?.(text),
    );
    return reply.toolCalls.length ? reply : extractInlineCalls(reply.content);
  }

  private async send(body: { model: string } & Record<string, unknown>, onText?: (text: string) => void): Promise<ChatReply> {
    const signal = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS);
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({ ...body, stream: true, keep_alive: KEEP_ALIVE }),
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw toModelError(data.error ?? "", response.status, body.model);
      }
      return await readStream(response.body, body.model, onText);
    } catch (error) {
      if (error instanceof ModelUnavailableError || error instanceof ModelFormatError) throw error;
      if (signal.aborted) {
        throw new ModelUnavailableError(
          "Model odpowiada zbyt długo. Zamknij zbędne programy albo przełącz w Ustawieniach na mniejszy model.",
        );
      }
      throw new ModelUnavailableError(
        "Nie mogę połączyć się z modelem AI. Sprawdź, czy na komputerze z aplikacją działa Ollama.",
      );
    }
  }
}

function toOllamaMessage(turn: ChatTurn) {
  if (turn.role === "tool") return { role: "tool", tool_name: turn.toolName, content: turn.content };
  if (turn.role === "assistant" && turn.toolCalls?.length) {
    return {
      role: "assistant",
      content: turn.content,
      tool_calls: turn.toolCalls.map((call) => ({ type: "function", function: { name: call.name, arguments: call.arguments } })),
    };
  }
  return { role: turn.role, content: turn.content };
}

/** Ollama wysyła po jednym obiekcie JSON w linii. */
async function readStream(
  body: ReadableStream<Uint8Array>,
  model: string,
  onText?: (text: string) => void,
): Promise<ChatReply> {
  const decoder = new TextDecoder();
  const toolCalls: ToolCall[] = [];
  let buffer = "";
  let text = "";
  let finished = false;

  const handleLine = (line: string) => {
    if (!line.trim()) return;
    const chunk = JSON.parse(line) as OllamaChunk;
    if (chunk.error) throw toModelError(chunk.error, 500, model);
    for (const { function: call } of chunk.message?.tool_calls ?? []) {
      if (call?.name) toolCalls.push({ name: call.name, arguments: call.arguments ?? {} });
    }
    if (chunk.message?.content) {
      text += chunk.message.content;
      onText?.(text);
    }
    if (chunk.done) {
      finished = true;
      if (chunk.done_reason === "length") throw new ModelFormatError("Odpowiedź była za długa i została ucięta.");
    }
  };

  for await (const bytes of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(handleLine);
  }
  handleLine(buffer);
  if (!finished) throw new ModelFormatError("Odpowiedź modelu urwała się w połowie.");
  return { content: text, toolCalls };
}

/** Mniejsze modele czasem wypisują wywołanie jako zwykły tekst w znaczniku <tool_call>. */
function extractInlineCalls(content: string): ChatReply {
  const toolCalls: ToolCall[] = [];
  const rest = content.replace(/<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>|$)/g, (_match, json: string) => {
    try {
      const call = JSON.parse(json) as { name?: unknown; arguments?: unknown };
      if (typeof call.name === "string") toolCalls.push({ name: call.name, arguments: call.arguments ?? {} });
    } catch {
      // Uszkodzonego wywołania nie da się wykonać, więc je pomijamy.
    }
    return "";
  });
  return { content: rest.trim(), toolCalls };
}

function toModelError(message: string, status: number, model: string): ModelUnavailableError {
  if (status === 404) {
    return new ModelUnavailableError(
      `Model ${modelLabel(model)} nie jest pobrany. Administrator może go pobrać poleceniem: ollama pull ${model}`,
    );
  }
  if (/memory|alloc/i.test(message)) {
    return new ModelUnavailableError(
      "Za mało wolnej pamięci na ten model. Zamknij zbędne programy albo przełącz w Ustawieniach na mniejszy model.",
    );
  }
  if (/tools/i.test(message)) {
    return new ModelUnavailableError(`Model ${modelLabel(model)} nie obsługuje czatu z narzędziami. Wybierz inny w Ustawieniach.`);
  }
  return new ModelUnavailableError("Model AI zgłosił błąd. Uruchom Ollamę ponownie i spróbuj jeszcze raz.");
}
