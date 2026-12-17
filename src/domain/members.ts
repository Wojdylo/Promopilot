import { UserFacingError } from "@/agent/errors";
import { db } from "@/lib/db";
import type { MemberInput } from "./schemas";

export async function saveMember(id: string | null, input: MemberInput) {
  const data = { ...input, jobTitle: input.jobTitle || null };
  const sameEmail = await db.member.findUnique({ where: { email: input.email } });
  if (sameEmail && sameEmail.id !== id) {
    throw new UserFacingError(
      sameEmail.active ? "Osoba z tym adresem jest już na liście." : "Ten adres jest na liście, ale bez dostępu. Przywróć go zamiast dodawać.",
    );
  }
  if (!id) return db.member.create({ data });
  if (input.role !== "ADMIN") await assertAnotherAdmin(id);
  return db.member.update({ where: { id }, data });
}

/** Odbieramy dostęp zamiast kasować, żeby historia i statystyki się zgadzały. */
export async function setMemberActive(id: string, active: boolean) {
  if (!active) await assertAnotherAdmin(id);
  await db.member.update({ where: { id }, data: { active } });
}

async function assertAnotherAdmin(id: string) {
  const others = await db.member.count({ where: { role: "ADMIN", active: true, isDemo: false, id: { not: id } } });
  const member = await db.member.findUnique({ where: { id } });
  if (member?.role === "ADMIN" && member.active && others === 0) {
    throw new UserFacingError("To jedyny administrator. Najpierw nadaj tę rolę komuś innemu.");
  }
}

/** Osoby, którym można przypisać zadanie. */
export const getActiveMembers = () =>
  db.member.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
