import { TZDate } from "@date-fns/tz";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { pl } from "date-fns/locale";

/**
 * Daty w bazie są w UTC, a ludzie i plan kampanii myślą czasem polskim.
 * Wszystkie przeliczenia, łącznie ze zmianą czasu, odbywają się tutaj.
 */
export const TIME_ZONE = "Europe/Warsaw";

/** Kampania trwa od 21 dni przed do 3 dni po wydarzeniu. */
export const CAMPAIGN_START = -21;
export const CAMPAIGN_END = 3;

/** Godzina, na którą domyślnie ustawiamy termin zadania. */
const TASK_HOUR = 12;

const inWarsaw = (date: Date) => new TZDate(date.getTime(), TIME_ZONE);

/** Łączy wartości pól formularza („2026-05-14”, „19:30”) w moment w czasie. */
export function fromWarsawInput(date: string, time: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(new TZDate(year, month - 1, day, hour, minute, 0, 0, TIME_ZONE).getTime());
}

export const toDateInput = (date: Date) => format(inWarsaw(date), "yyyy-MM-dd");
export const toTimeInput = (date: Date) => format(inWarsaw(date), "HH:mm");

export const formatDate = (date: Date) => format(inWarsaw(date), "d MMMM yyyy", { locale: pl });
export const formatShortDate = (date: Date) => format(inWarsaw(date), "EEE, d MMM", { locale: pl });
export const formatWeekday = (date: Date) => format(inWarsaw(date), "EEEE, d MMMM", { locale: pl });
export const formatMonth = (date: Date) => format(inWarsaw(date), "LLLL yyyy", { locale: pl });
/** Termin do treści postów, bez roku. */
export const formatPostDate = (date: Date) => format(inWarsaw(date), "EEEE, d MMMM, HH:mm", { locale: pl });
/** „2026-05-14” jako „14 maja 2026”. */
export const formatDay = (day: string) => formatDate(fromWarsawInput(day, "12:00"));
export const formatDateTime = (date: Date) =>
  format(inWarsaw(date), "EEEE, d MMMM yyyy, HH:mm", { locale: pl });

/** Przesuwa dzień zapisany jako „2026-05-14”. Działa na samych datach, więc zmiana czasu nie ma znaczenia. */
export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Liczba dni kalendarzowych od `from` do `to` liczona w czasie polskim. */
export const daysBetween = (from: Date, to: Date) =>
  differenceInCalendarDays(inWarsaw(to), inWarsaw(from));

/** Zamienia „T-14” na konkretny termin zadania. */
export function offsetToDueDate(eventStart: Date, offset: number): Date {
  const day = addDays(inWarsaw(eventStart), offset);
  return new Date(
    new TZDate(day.getFullYear(), day.getMonth(), day.getDate(), TASK_HOUR, 0, 0, 0, TIME_ZONE).getTime(),
  );
}

export function formatOffset(offset: number): string {
  if (offset === 0) return "dzień wydarzenia";
  return offset < 0 ? `T${offset}` : `T+${offset}`;
}

/**
 * Najwcześniejszy dzień, od którego da się jeszcze planować.
 * Gdy do wydarzenia zostało 8 dni, plan zaczyna się od T-8, a nie od T-21.
 * Zwraca null, gdy wydarzenie już się odbyło.
 */
export function planningWindow(eventStart: Date, now: Date): { from: number; to: number } | null {
  const daysLeft = daysBetween(now, eventStart);
  if (daysLeft < 0) return null;
  return { from: Math.max(CAMPAIGN_START, -daysLeft), to: CAMPAIGN_END };
}

/** Poniedziałek 00:00 i niedziela 23:59 bieżącego tygodnia w czasie polskim. */
export function currentWeek(now: Date): { start: Date; end: Date } {
  const local = inWarsaw(now);
  const sinceMonday = (local.getDay() + 6) % 7;
  const monday = addDays(local, -sinceMonday);
  const nextMonday = addDays(monday, 7);
  const midnight = (d: Date) =>
    new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0, TIME_ZONE).getTime();
  return { start: new Date(midnight(monday)), end: new Date(midnight(nextMonday) - 1) };
}
