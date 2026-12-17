import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runChat } from "@/agent/chat";
import type { ChatLlm, ChatReply, ChatRequest } from "@/agent/llm";
import { OllamaLlm } from "@/agent/ollama";
import { bindTools } from "@/domain/agent-tools";
import { clearChat, getChat, sendChat } from "@/domain/chat";
import { formatDay, shiftDay, toDateInput } from "@/domain/dates";
import { createEvent } from "@/domain/events";
import { approveProposal, getPendingProposals, rejectProposal } from "@/domain/proposals";
import { createTask, setTaskStatus } from "@/domain/tasks";
import { db } from "@/lib/db";

const inDays = (days: number) => shiftDay(toDateInput(new Date()), days);
let memberId = "";
let eventId = "";
let eventName = "";
let counter = 0;

beforeAll(async () => {
  memberId = (await db.member.create({ data: { email: "narzedzia@example.com", name: "Iga Testowa" } })).id;
});
beforeEach(async () => {
  eventName = `Turniej ${++counter}`;
  const event = await createEvent(
    {
      name: eventName, date: inDays(30), time: "18:00", location: "Hala", audience: "studenci", goal: "zabawa",
      targetAttendance: null, channels: ["instagram"], notes: "Kontakt: ktos@example.com",
    },
    memberId,
  );
  eventId = event.id;
  await db.agentProposal.deleteMany({ where: { memberId } });
});

const use = (name: string, args: unknown = {}, context = { memberId, eventId: eventId as string | null }) =>
  bindTools(context).find((tool) => tool.name === name)!.run(args);
const addTask = (title = "Druk plakatów") =>
  createTask(eventId, { title, description: "", channel: "poster", date: inDays(10), assigneeId: null }, memberId);
const eventTasks = () => db.task.findMany({ where: { eventId } });

describe("narzędzia odczytu", () => {
  it("opisują wydarzenie bez danych osobowych", async () => {
    const text = await use("szczegoly_wydarzenia");
    expect(text).toContain(eventName);
    expect(text).not.toContain("ktos@example.com");
  });

  it("filtrują zadania", async () => {
    await addTask("Moje");
    await addTask("Cudze");
    await db.task.updateMany({ where: { eventId, title: "Moje" }, data: { assigneeId: memberId } });
    const text = await use("lista_zadan", { tylko_moje: true });
    expect(text).toContain("Moje");
    expect(text).not.toContain("Cudze");
  });

  it("proszą o doprecyzowanie, gdy nie wiadomo, o co chodzi", async () => {
    await expect(use("lista_postow", {}, { memberId, eventId: null })).rejects.toThrow("Zapytaj użytkownika");
    await expect(use("lista_postow", { wydarzenie: "Nieistniejące" })).rejects.toThrow("Nie ma „Nieistniejące”");
  });
});

describe("zmiany proponowane przez agenta", () => {
  it("nowe zadanie powstaje dopiero po zatwierdzeniu i tylko raz", async () => {
    const answer = await use("dodaj_zadanie", { tytul: "Rolka", kanal: "tiktok", data: inDays(3), osoba: "ja", opis: null });
    expect(answer).toContain("NIE jest jeszcze wykonana");
    expect(await eventTasks()).toHaveLength(0);

    const [proposal] = await getPendingProposals(memberId);
    expect(proposal.preview).toContain("Osoba: Iga Testowa");
    const clicks = await Promise.allSettled([approveProposal(proposal.id, memberId), approveProposal(proposal.id, memberId)]);
    expect(clicks.filter((click) => click.status === "fulfilled")).toHaveLength(1);
    expect(await eventTasks()).toMatchObject([{ title: "Rolka", assigneeId: memberId }]);
  });

  it("odrzucona propozycja niczego nie zmienia", async () => {
    await addTask();
    await use("zmien_zadanie", { zadanie: "plakat", status: "DONE" });
    const [proposal] = await getPendingProposals(memberId);
    await rejectProposal(proposal.id, memberId);
    expect((await eventTasks())[0].status).toBe("TODO");
    await expect(approveProposal(proposal.id, memberId)).rejects.toThrow("już rozpatrzona");
  });

  it("pokazuje, co się zmieni, i zapisuje po zgodzie", async () => {
    await addTask();
    await use("zmien_zadanie", { zadanie: "Druk plakatów", data: inDays(12), status: "IN_PROGRESS" });
    const [proposal] = await getPendingProposals(memberId);
    expect(proposal.preview).toEqual([`Termin: ${formatDay(inDays(10))} → ${formatDay(inDays(12))}`, "Status: Do zrobienia → W trakcie"]);
    await approveProposal(proposal.id, memberId);
    const [task] = await eventTasks();
    expect([toDateInput(task.dueAt), task.status]).toEqual([inDays(12), "IN_PROGRESS"]);
  });

  it("nie nadpisuje zadania, które ktoś zmienił po przygotowaniu propozycji", async () => {
    await addTask();
    await use("zmien_zadanie", { zadanie: "Druk plakatów", data: inDays(12) });
    const [task] = await eventTasks();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await setTaskStatus(task.id, "DONE", memberId);
    const [proposal] = await getPendingProposals(memberId);
    await expect(approveProposal(proposal.id, memberId)).rejects.toThrow("Ktoś zmienił");
    expect((await eventTasks())[0].status).toBe("DONE");
    expect(await getPendingProposals(memberId)).toHaveLength(1);
  });

  it("cudzej propozycji nie da się zatwierdzić", async () => {
    await use("dodaj_zadanie", { tytul: "Rolka", kanal: "tiktok", data: inDays(3) });
    const [proposal] = await getPendingProposals(memberId);
    await expect(approveProposal(proposal.id, "ktoś-inny")).rejects.toThrow("Nie znaleziono");
  });

  it.each([
    ["termin w przeszłości", { tytul: "X", kanal: "email", data: "2020-01-01" }, "już minął"],
    ["nieznany kanał", { tytul: "X", kanal: "radio", data: inDays(3) }, "Złe argumenty"],
    ["obca osoba", { tytul: "X", kanal: "email", data: inDays(3), osoba: "Nieznajomy" }, "Nie ma „Nieznajomy”"],
  ])("odrzuca: %s", async (_name, args, message) => {
    await expect(use("dodaj_zadanie", args)).rejects.toThrow(message);
    expect(await getPendingProposals(memberId)).toHaveLength(0);
  });
});

describe("rozmowa", () => {
  /** Model, który odpowiada kolejno podanymi krokami. */
  const scripted = (...replies: ChatReply[]) => {
    const requests: ChatRequest[] = [];
    const llm: ChatLlm = {
      async chat(request) {
        requests.push({ ...request, messages: [...request.messages] });
        return replies.shift() ?? { content: "", toolCalls: [{ name: "x", arguments: {} }] };
      },
    };
    return { llm, requests };
  };
  const tool = { name: "x", description: "", parameters: {}, status: "Sprawdzam…", run: async () => "wynik" };

  it("przekazuje wynik narzędzia modelowi i pokazuje postęp", async () => {
    const { llm, requests } = scripted({ content: "", toolCalls: [{ name: "x", arguments: {} }] }, { content: "Gotowe", toolCalls: [] });
    const statuses: string[] = [];
    const result = await runChat({ llm, model: "m", messages: [], tools: [tool], onStatus: (text) => statuses.push(text) });
    expect(result.content).toBe("Gotowe");
    expect(requests[1].messages.at(-1)).toEqual({ role: "tool", toolName: "x", content: "wynik" });
    expect(statuses[0]).toBe("Sprawdzam…");
  });

  it("przerywa pętlę wywołań i w ostatnim kroku odbiera narzędzia", async () => {
    const { llm, requests } = scripted();
    await runChat({ llm, model: "m", messages: [], tools: [tool] });
    expect(requests).toHaveLength(5);
    expect(requests[4].tools).toEqual([]);
  });

  it("zapisuje wiadomości z propozycją i maskuje dane osobowe", async () => {
    await sendChat({ memberId, eventId, text: "Dodaj zadanie, kontakt 500 600 700" });
    const [question, answer] = await getChat(memberId, eventId);
    expect(question.content).not.toContain("500 600 700");
    expect(answer.proposals).toHaveLength(1);
    expect(await getChat(memberId, null)).toEqual([]);

    await clearChat(memberId, eventId);
    expect(await getChat(memberId, eventId)).toEqual([]);
    expect(await getPendingProposals(memberId)).toEqual([]);
  });

  it("po błędzie modelu nie zostawia w rozmowie pytania bez odpowiedzi", async () => {
    vi.stubEnv("FAKE_LLM", "0");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    try {
      await expect(sendChat({ memberId, eventId, text: "Co zostało?" })).rejects.toThrow(/Ollama/);
      expect(await getChat(memberId, eventId)).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("czyta wywołania narzędzi z Ollamy, także wypisane jako tekst", async () => {
    const respond = (...chunks: object[]) =>
      vi.stubGlobal("fetch", vi.fn(async () => new Response(chunks.map((chunk) => JSON.stringify(chunk)).join("\n"))));
    const ask = () => new OllamaLlm("http://x").chat({ model: "m", messages: [{ role: "user", content: "hej" }], tools: [tool] });
    const expected = { content: "", toolCalls: [{ name: "x", arguments: { a: 1 } }] };
    try {
      respond({ message: { content: "", tool_calls: [{ function: { name: "x", arguments: { a: 1 } } }] } }, { done: true });
      expect(await ask()).toEqual(expected);
      respond({ message: { content: '<tool_call>{"name":"x","arguments":{"a":1}}</tool_call>' } }, { done: true });
      expect(await ask()).toEqual(expected);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
