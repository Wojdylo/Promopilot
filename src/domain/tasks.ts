import { UserFacingError } from "@/agent/errors";
import { db } from "@/lib/db";
import { logActivity } from "./activity";
import { fromWarsawInput } from "./dates";
import { getEventOrThrow } from "./events";
import { assertActiveMembers } from "./plans";
import { TASK_STATUS_LABELS, type TaskInput, type TaskStatus } from "./schemas";

async function getTaskOrThrow(id: string) {
  const task = await db.task.findUnique({ where: { id } });
  if (!task) throw new UserFacingError("Nie znaleziono zadania. Odśwież stronę.");
  return task;
}

const toRow = ({ date, ...rest }: TaskInput) => ({ ...rest, dueAt: fromWarsawInput(date, "12:00") });

export async function createTask(eventId: string, input: TaskInput, memberId: string) {
  await getEventOrThrow(eventId);
  await assertActiveMembers([input.assigneeId]);
  const task = await db.task.create({ data: { ...toRow(input), eventId } });
  await logActivity(`Nowe zadanie: ${task.title}`, memberId, eventId);
  return eventId;
}

export async function updateTask(id: string, input: TaskInput) {
  const task = await getTaskOrThrow(id);
  if (input.assigneeId !== task.assigneeId) await assertActiveMembers([input.assigneeId]);
  await db.task.update({ where: { id }, data: toRow(input) });
  return task.eventId;
}

export async function setTaskStatus(id: string, status: TaskStatus, memberId: string) {
  const task = await getTaskOrThrow(id);
  await db.task.update({ where: { id }, data: { status } });
  await logActivity(`${task.title}: ${TASK_STATUS_LABELS[status].toLowerCase()}`, memberId, task.eventId);
  return task.eventId;
}

export async function deleteTask(id: string, memberId: string) {
  const task = await getTaskOrThrow(id);
  await db.task.delete({ where: { id } });
  await logActivity(`Usunięto zadanie: ${task.title}`, memberId, task.eventId);
  return task.eventId;
}
