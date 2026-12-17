import { runChat } from "@/agent/chat";
import { UserFacingError } from "@/agent/errors";
import { eventBrief } from "@/agent/event-brief";
import { getLlm, type ChatTurn } from "@/agent/llm";
import { CHAT_PROMPT } from "@/agent/system-prompt";
import { db } from "@/lib/db";
import { bindTools, todayLine } from "./agent-tools";
import { getEventOrThrow } from "./events";
import { trackGeneration } from "./generations";
import { redactPersonalData } from "./privacy";
import { toProposalView, type ProposalView } from "./proposals";
import { getSettings } from "./settings";

/** Ile ostatnich wiadomości widzi model, a ile pokazujemy na ekranie. */
const MODEL_HISTORY = 8;
const SCREEN_HISTORY = 40;

export interface ChatMessageView {
  id: string;
  role: string;
  content: string;
  proposals: ProposalView[];
}

async function readHistory(memberId: string, eventId: string | null, take: number) {
  const messages = await db.chatMessage.findMany({
    where: { memberId, eventId },
    orderBy: { createdAt: "desc" },
    take,
    include: { proposals: { orderBy: { createdAt: "asc" } } },
  });
  return messages.reverse();
}

export async function getChat(memberId: string, eventId: string | null): Promise<ChatMessageView[]> {
  const messages = await readHistory(memberId, eventId, SCREEN_HISTORY);
  return messages.map(({ id, role, content, proposals }) => ({ id, role, content, proposals: proposals.map(toProposalView) }));
}

/** Usuwa rozmowę. Nierozpatrzone propozycje z tej rozmowy przestają obowiązywać. */
export async function clearChat(memberId: string, eventId: string | null) {
  await db.$transaction([
    db.agentProposal.updateMany({
      where: { memberId, status: "PENDING", message: { is: { eventId } } },
      data: { status: "REJECTED", decidedAt: new Date() },
    }),
    db.chatMessage.deleteMany({ where: { memberId, eventId } }),
  ]);
}

interface SendInput {
  memberId: string;
  eventId: string | null;
  text: string;
  onStatus?: (text: string) => void;
  onText?: (text: string) => void;
}

/** Odpowiada na wiadomość. Zmiany zaproponowane po drodze czekają na zatwierdzenie pod odpowiedzią. */
export async function sendChat({ memberId, eventId, text, onStatus, onText }: SendInput) {
  const event = eventId ? await getEventOrThrow(eventId) : null;
  const { activeModel: model } = await getSettings();
  // Danych osobowych o stałym formacie nie zapisujemy ani nie pokazujemy modelowi.
  const question = await db.chatMessage.create({ data: { memberId, eventId, role: "USER", content: redactPersonalData(text) } });

  const context = event ? `Użytkownik ma otwarte wydarzenie:\n${eventBrief(event)}` : "Użytkownik nie ma otwartego żadnego wydarzenia.";
  const messages: ChatTurn[] = [
    { role: "system", content: `${CHAT_PROMPT}\n\n${todayLine()}\n\n${context}` },
    ...(await readHistory(memberId, eventId, MODEL_HISTORY)).map(({ role, content }) => ({
      role: role === "USER" ? ("user" as const) : ("assistant" as const),
      content,
    })),
  ];

  const proposalIds: string[] = [];
  try {
    onStatus?.("Zastanawiam się…");
    const { result } = await trackGeneration({ kind: "CHAT", model, eventId, memberId }, () =>
      runChat({
        llm: getLlm(),
        model,
        messages,
        tools: bindTools({ memberId, eventId, onProposal: (id) => proposalIds.push(id) }),
        onStatus,
        onText,
      }),
    );
    const content = result.content || (proposalIds.length ? "Propozycja jest gotowa. Sprawdź podgląd i zdecyduj." : "");
    if (!content) throw new UserFacingError("Model nie odpowiedział. Zadaj pytanie jeszcze raz, innymi słowami.");
    const message = await db.chatMessage.create({ data: { memberId, eventId, role: "ASSISTANT", content } });
    await db.agentProposal.updateMany({ where: { id: { in: proposalIds } }, data: { messageId: message.id } });
  } catch (error) {
    // Pytanie bez odpowiedzi i propozycje bez wyjaśnienia tylko myliłyby w rozmowie. Treść pytania wraca do pola tekstowego.
    await db.agentProposal.deleteMany({ where: { id: { in: proposalIds } } });
    await db.chatMessage.deleteMany({ where: { id: question.id } });
    throw error;
  }
}
