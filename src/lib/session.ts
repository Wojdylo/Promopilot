import "server-only";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { cache } from "react";
import { UserFacingError } from "@/agent/errors";
import { authOptions } from "./auth";
import { db } from "./db";

const SEEN_EVERY_MS = 10 * 60_000;

/**
 * Aktualnie zalogowana osoba. Przy każdym żądaniu sprawdzamy bazę, a nie samo ciasteczko,
 * więc usunięcie kogoś z listy odbiera dostęp od razu.
 */
export const getMember = cache(async () => {
  const session = await getServerSession(authOptions);
  if (!session?.user.memberId) return null;
  const member = await db.member.findUnique({ where: { id: session.user.memberId } });
  if (!member?.active) return null;

  // „Ostatnio widziany” zasila statystykę aktywnych użytkowników.
  if (!member.lastSeenAt || Date.now() - member.lastSeenAt.getTime() > SEEN_EVERY_MS) {
    await db.member.update({ where: { id: member.id }, data: { lastSeenAt: new Date() } });
  }
  return member;
});

/** Dla stron: niezalogowanych odsyła do logowania. */
export async function requirePageMember() {
  const member = await getMember();
  if (!member) redirect("/logowanie");
  return member;
}

/** Dla akcji i API: zgłasza błąd zamiast przekierowania. */
export async function requireMember() {
  const member = await getMember();
  if (!member) throw new UserFacingError("Sesja wygasła. Zaloguj się ponownie.");
  return member;
}

export async function requireAdmin() {
  const member = await requireMember();
  if (member.role !== "ADMIN") throw new UserFacingError("Tę zmianę może zrobić tylko administrator.");
  return member;
}
