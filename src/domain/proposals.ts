import { z } from "zod";
import { UserFacingError } from "@/agent/errors";
import { db } from "@/lib/db";
import { logActivity } from "./activity";
import { TASK_STATUSES, taskSchema } from "./schemas";
import { createTask, setTaskStatus, updateTask } from "./tasks";

/**
 * Zmiany zaproponowane przez agenta. Agent zapisuje tylko propozycję,
 * a wykonuje ją dopiero kliknięcie „Zatwierdź” przez osobę, która o nią prosiła.
 */
const payloadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("CREATE_TASK"), eventId: z.string(), input: taskSchema }),
  z.object({ kind: z.literal("UPDATE_TASK"), taskId: z.string(), input: taskSchema, status: z.enum(TASK_STATUSES) }),
]);

export interface NewProposal {
  memberId: string;
  eventId: string;
  payload: z.infer<typeof payloadSchema>;
  title: string;
  preview: string[];
}

export interface ProposalView {
  id: string;
  title: string;
  preview: string[];
  status: string;
}

export const toProposalView = (row: { id: string; title: string; preview: unknown; status: string }): ProposalView => ({
  id: row.id,
  title: row.title,
  preview: z.array(z.string()).catch([]).parse(row.preview),
  status: row.status,
});

export const createProposal = (data: NewProposal) => db.agentProposal.create({ data });

export const getPendingProposals = async (memberId: string) =>
  (await db.agentProposal.findMany({ where: { memberId, status: "PENDING" }, orderBy: { createdAt: "asc" } })).map(toProposalView);

export async function approveProposal(id: string, memberId: string) {
  const proposal = await findPending(id, memberId);
  const payload = payloadSchema.parse(proposal.payload);

  // Najpierw rezerwujemy propozycję, żeby podwójne kliknięcie nie wykonało jej dwa razy.
  await decide(id, "APPROVED");
  try {
    if (payload.kind === "CREATE_TASK") {
      await createTask(payload.eventId, payload.input, memberId);
      return;
    }
    const task = await db.task.findUnique({ where: { id: payload.taskId } });
    if (!task) throw new UserFacingError("Tego zadania już nie ma. Odrzuć propozycję.");
    if (task.updatedAt > proposal.createdAt) {
      throw new UserFacingError("Ktoś zmienił to zadanie po przygotowaniu propozycji. Odrzuć ją i poproś o nową.");
    }
    await updateTask(task.id, payload.input);
    if (task.status !== payload.status) await setTaskStatus(task.id, payload.status, memberId);
    else await logActivity(proposal.title, memberId, task.eventId);
  } catch (error) {
    await db.agentProposal.update({ where: { id }, data: { status: "PENDING", decidedAt: null } });
    throw error;
  }
}

export async function rejectProposal(id: string, memberId: string) {
  await findPending(id, memberId);
  await decide(id, "REJECTED");
}

const ALREADY_DECIDED = "Ta propozycja jest już rozpatrzona. Odśwież stronę.";

async function findPending(id: string, memberId: string) {
  const proposal = await db.agentProposal.findFirst({ where: { id, memberId } });
  if (!proposal) throw new UserFacingError("Nie znaleziono propozycji. Odśwież stronę.");
  if (proposal.status !== "PENDING") throw new UserFacingError(ALREADY_DECIDED);
  return proposal;
}

async function decide(id: string, status: "APPROVED" | "REJECTED") {
  const { count } = await db.agentProposal.updateMany({
    where: { id, status: "PENDING" },
    data: { status, decidedAt: new Date() },
  });
  if (!count) throw new UserFacingError(ALREADY_DECIDED);
}
