import { formatDateTime } from "@/domain/dates";
import type { EventFacts } from "@/domain/fact-check";
import { redactPersonalData } from "@/domain/privacy";

/** Opis wydarzenia dla modelu. Dane osobowe o stałym formacie są maskowane. */
export function eventBrief(event: EventFacts): string {
  const lines = [
    `Nazwa: ${event.name}`,
    `Termin: ${formatDateTime(event.startsAt)}`,
    `Miejsce: ${event.location}`,
    `Grupa docelowa: ${event.audience}`,
    `Cel: ${event.goal}`,
  ];
  if (event.targetAttendance) lines.push(`Oczekiwana liczba uczestników: ${event.targetAttendance}`);
  lines.push(`Uwagi: ${event.notes || "brak"}`);
  return redactPersonalData(lines.join("\n"));
}
