import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ModelFormatError, ModelUnavailableError } from "@/agent/errors";
import { FakeLlm } from "@/agent/fake-llm";
import type { Llm, LlmRequest } from "@/agent/llm";
import { OllamaLlm } from "@/agent/ollama";
import { parsePartialJson } from "@/agent/partial-json";
import { generatePlan } from "@/agent/plan";
import { generatePost } from "@/agent/posts";
import { GenerationQueue } from "@/agent/queue";
import { generateStructured } from "@/agent/structured";
import { CHANNEL_IDS } from "@/domain/channels";
import { fromWarsawInput } from "@/domain/dates";
import { checkFacts } from "@/domain/fact-check";

const event = {
  name: "Koncert plenerowy", startsAt: fromWarsawInput("2027-05-14", "19:00"), location: "Plac przed ratuszem",
  audience: "mieszkańcy miasta", goal: "pełny plac", targetAttendance: 300, notes: "Kontakt: ktos@example.com",
};
const base = { model: "test", system: "", prompt: "Zadanie", temperature: 0, purpose: "test" };

/** Model, który odpowiada kolejno podanymi tekstami i zapamiętuje prośby. */
function scripted(...answers: (string | Error)[]) {
  const prompts: string[] = [];
  const llm: Llm = {
    async generate(request: LlmRequest) {
      prompts.push(request.prompt);
      const answer = answers.shift() ?? "{}";
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  return { llm, prompts };
}

describe("odpowiedzi w ustalonym formacie", () => {
  const schema = z.object({ tekst: z.string().min(1) });

  it("ponawia prośbę po złym formacie i mówi, co poprawić", async () => {
    const { llm, prompts } = scripted("to nie JSON", '{"tekst":""}', '{"tekst":"ok"}');
    const result = await generateStructured(llm, { ...base, schema });
    expect(result).toEqual({ value: { tekst: "ok" }, attempts: 3 });
    expect(prompts[1]).toContain("JSON");
    expect(prompts[2]).toContain("tekst");
  });

  it("po trzech nieudanych próbach zwraca czytelny komunikat", async () => {
    const { llm, prompts } = scripted("x", "x", "x", '{"tekst":"za późno"}');
    await expect(generateStructured(llm, { ...base, schema })).rejects.toThrow("złym formacie");
    expect(prompts).toHaveLength(3);
  });

  it("nie ponawia, gdy Ollama nie działa", async () => {
    const { llm, prompts } = scripted(new ModelUnavailableError("brak"));
    await expect(generateStructured(llm, { ...base, schema })).rejects.toThrow("brak");
    expect(prompts).toHaveLength(1);
  });
});

describe("niedokończony JSON", () => {
  it.each([
    ['{"tekst":"Cześć, stu', { tekst: "Cześć, stu" }],
    ['{"tekst":"a \\"b\\" c\\', { tekst: 'a "b" c' }],
    ['{"tekst":"ok","hashtagi":["kino","noc', { tekst: "ok", hashtagi: ["kino", "noc"] }],
    ['{"tekst":"ok","hash', { tekst: "ok" }],
  ])("odczytuje %s", (text, expected) => expect(parsePartialJson(text)).toEqual(expected));
  it("zwraca null bez początku obiektu", () => expect(parsePartialJson("hm")).toBeNull());
});

describe("plan kampanii", () => {
  it("trzyma się okna dni i sortuje działania", async () => {
    const plan = await generatePlan({
      llm: new FakeLlm(), model: "test", event, channels: ["instagram", "email"], window: { from: -8, to: 3 },
    });
    const offsets = plan.tasks.map((task) => task.offset);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(-8);
    expect(plan.slogans).toHaveLength(3);
    expect(new Set(plan.tasks.map((task) => task.id)).size).toBe(plan.tasks.length);
  });

  it("odrzuca dzień spoza okna", async () => {
    const messages = JSON.stringify({ hasla: ["a", "b", "c"], komunikaty: ["a", "b", "c"] });
    const action = (dzien: number) => ({ dzien, tytul: "t", opis: "o" });
    const { llm, prompts } = scripted(
      messages,
      JSON.stringify({ dzialania: [action(-20), action(0)] }),
      JSON.stringify({ dzialania: [action(-5), action(0)] }),
    );
    const plan = await generatePlan({ llm, model: "test", event, channels: ["email"], window: { from: -8, to: 3 } });
    expect(plan.tasks.map((task) => task.offset)).toEqual([-5, 0]);
    expect(prompts).toHaveLength(3);
  });
});

describe("posty", () => {
  const options = { llm: new FakeLlm(), model: "test", event, action: "CREATE" as const, tone: "", samples: [] };

  it.each(CHANNEL_IDS)("%s: termin i miejsce dopisuje kod, a fakty się zgadzają", async (channel) => {
    const partials: string[] = [];
    const { content } = await generatePost({ ...options, channel, onPartial: (text) => partials.push(text) });
    expect(content).toContain("14 maja");
    expect(content).toContain("Plac przed ratuszem");
    expect(checkFacts(content, event)).toEqual([]);
    expect(partials.length).toBeGreaterThan(0);
  });

  it("nie przekazuje modelowi danych osobowych i bloku z terminem", async () => {
    const { llm, prompts } = scripted(JSON.stringify({ naglowek: "a", tekst: "b" }));
    await generatePost({
      ...options, llm, channel: "screen", action: "SHORTER", samples: ["Pisz na 500 600 700"],
      current: "HASŁO\n\n📅 piątek\n📍 gdzieś",
    });
    expect(prompts[0]).not.toMatch(/ktos@example|500 600|📅|📍/);
    expect(prompts[0]).toContain("HASŁO");
  });
});

describe("kolejka", () => {
  const job = (key: string, memberId = "a") => ({ key, memberId, eventId: "e" });

  it("wykonuje prace po kolei i podaje miejsce", async () => {
    const queue = new GenerationQueue();
    const order: string[] = [];
    const positions: number[] = [];
    const first = Promise.withResolvers<void>();
    const a = queue.run(job("1"), async () => { await first.promise; order.push("1"); });
    const b = queue.run(job("2"), async () => { order.push("2"); });
    const c = queue.run({ ...job("3"), onPosition: (p) => positions.push(p) }, async () => { order.push("3"); });
    expect(queue.activeFor("e")).toEqual(["1", "2", "3"]);
    first.resolve();
    await Promise.all([a, b, c]);
    expect(order).toEqual(["1", "2", "3"]);
    expect(positions).toEqual([2, 1, 0]);
    expect(queue.activeFor("e")).toEqual([]);
  });

  it("po błędzie przechodzi do następnej pracy", async () => {
    const queue = new GenerationQueue();
    const failing = queue.run(job("1"), async () => { throw new Error("awaria"); });
    const next = queue.run(job("2"), async () => "ok");
    await expect(failing).rejects.toThrow("awaria");
    await expect(next).resolves.toBe("ok");
  });

  it("odrzuca duplikat i nadmiar prac jednej osoby", async () => {
    const queue = new GenerationQueue();
    const wait = Promise.withResolvers<void>();
    const running = ["1", "2", "3"].map((key) => queue.run(job(key), () => wait.promise));
    await expect(queue.run(job("1", "b"), async () => {})).rejects.toThrow("właśnie powstaje");
    await expect(queue.run(job("4"), async () => {})).rejects.toThrow("w kolejce");
    wait.resolve();
    await Promise.all(running);
  });
});

describe("klient Ollamy", () => {
  afterEach(() => vi.unstubAllGlobals());
  const request: LlmRequest = { ...base, schema: {} };
  const respond = (body: string, status = 200) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));

  it("składa strumień w całość", async () => {
    respond('{"message":{"content":"{\\"a\\":"}}\n{"message":{"content":"1}"}}\n{"done":true,"done_reason":"stop"}');
    const seen: string[] = [];
    await expect(new OllamaLlm("http://x").generate({ ...request, onText: (t) => seen.push(t) })).resolves.toBe('{"a":1}');
    expect(seen).toEqual(['{"a":', '{"a":1}']);
  });

  it("rozpoznaje typowe problemy", async () => {
    const llm = new OllamaLlm("http://x");
    respond('{"error":"model not found"}', 404);
    await expect(llm.generate(request)).rejects.toThrow("nie jest pobrany");
    respond('{"error":"model requires more system memory"}', 500);
    await expect(llm.generate(request)).rejects.toThrow("Za mało wolnej pamięci");
    respond('{"message":{"content":"{"}}\n{"done":true,"done_reason":"length"}');
    await expect(llm.generate(request)).rejects.toThrow(ModelFormatError);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(llm.generate(request)).rejects.toThrow("Nie mogę połączyć się");
  });
});
