import { UserFacingError } from "@/agent/errors";
import { db } from "@/lib/db";
import { logActivity } from "./activity";
import { daysBetween, fromWarsawInput, offsetToDueDate } from "./dates";
import type { EventInput } from "./schemas";

const toRow = ({ date, time, ...rest }: EventInput) => ({ ...rest, startsAt: fromWarsawInput(date, time) });

export async function getEventOrThrow(id: string) {
  const event = await db.event.findUnique({ where: { id } });
  if (!event) throw new UserFacingError("Nie znaleziono wydarzenia. Mogło zostać usunięte.");
  return event;
}

export async function createEvent(input: EventInput, memberId: string) {
  const row = toRow(input);
  if (row.startsAt <= new Date()) throw new UserFacingError("Termin wydarzenia musi być w przyszłości.");
  const event = await db.event.create({ data: { ...row, createdById: memberId } });
  await logActivity(`Nowe wydarzenie: ${event.name}`, memberId, event.id);
  return event;
}

/** Zapisuje zmiany. Gdy przesuwa się dzień wydarzenia, niewykonane zadania przesuwają się razem z nim. */
export async function updateEvent(id: string, input: EventInput, memberId: string) {
  const before = await getEventOrThrow(id);
  const row = toRow(input);
  const shift = daysBetween(before.startsAt, row.startsAt);

  await db.$transaction(async (tx) => {
    await tx.event.update({ where: { id }, data: row });
    if (shift === 0) return;
    const tasks = await tx.task.findMany({ where: { eventId: id, status: { not: "DONE" } } });
    for (const task of tasks) {
      const dueAt = offsetToDueDate(row.startsAt, daysBetween(before.startsAt, task.dueAt));
      await tx.task.update({ where: { id: task.id }, data: { dueAt } });
    }
  });
  await logActivity(`Zmiana w wydarzeniu: ${row.name}`, memberId, id);
  return { shiftedDays: shift };
}

export async function deleteEvent(id: string, memberId: string) {
  const event = await getEventOrThrow(id);
  await db.event.delete({ where: { id } });
  await logActivity(`Usunięto wydarzenie: ${event.name}`, memberId);
}
