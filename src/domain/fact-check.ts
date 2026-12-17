import { TZDate } from "@date-fns/tz";
import { TIME_ZONE } from "./dates";

/**
 * Kontrola faktów w treści napisanej przez model.
 * Porównuje daty, dni tygodnia, godziny, kwoty i linki z danymi wydarzenia.
 * Nie wykryje zmyślonego nazwiska, więc jest pomocą dla człowieka, a nie jego zastępstwem.
 */
export interface EventFacts {
  name: string;
  startsAt: Date;
  location: string;
  audience: string;
  goal: string;
  targetAttendance: number | null;
  notes: string;
}

const MONTHS = [
  ["stycznia", "styczeń"], ["lutego", "luty"], ["marca", "marzec"], ["kwietnia", "kwiecień"],
  ["maja", "maj"], ["czerwca", "czerwiec"], ["lipca", "lipiec"], ["sierpnia", "sierpień"],
  ["września", "wrzesień"], ["października", "październik"], ["listopada", "listopad"], ["grudnia", "grudzień"],
];

/** Formy dni tygodnia; indeks zgodny z Date.getDay(). */
const WEEKDAYS = [
  ["niedziela", "niedzielę", "niedzieli"], ["poniedziałek", "poniedziałku"], ["wtorek", "wtorku"],
  ["środa", "środę", "środy"], ["czwartek", "czwartku"], ["piątek", "piątku"], ["sobota", "sobotę", "soboty"],
];

const PLACEHOLDER = /\[UZUPEŁNIJ[^\]]*\]/gi;

/** Granica słowa, która rozumie polskie litery (\b ich nie obsługuje). */
const word = (pattern: string) => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, "giu");

export const findPlaceholders = (content: string) => content.match(PLACEHOLDER) ?? [];

export function checkFacts(content: string, event: EventFacts): string[] {
  const warnings = new Set<string>();
  const start = new TZDate(event.startsAt.getTime(), TIME_ZONE);
  const source = [event.name, event.location, event.audience, event.goal, event.notes].join("\n").toLowerCase();
  const mentioned = (fragment: string) => source.includes(fragment.toLowerCase());

  // Daty słowne: „14 maja”.
  const monthPattern = MONTHS.map(([genitive]) => genitive).join("|");
  for (const match of content.matchAll(word(`(\\d{1,2})\\s+(${monthPattern})`))) {
    const month = MONTHS.findIndex(([genitive]) => genitive === match[2].toLowerCase());
    const correct = Number(match[1]) === start.getDate() && month === start.getMonth();
    if (!correct && !mentioned(match[0])) warnings.add(`Data „${match[0]}” nie zgadza się z datą wydarzenia.`);
  }

  // Daty liczbowe: „14.05” lub „14.05.2026”.
  for (const match of content.matchAll(/(?<![\d.])(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?![\d])/g)) {
    const [, day, month, year] = match;
    if (Number(month) < 1 || Number(month) > 12) continue;
    const correct =
      Number(day) === start.getDate() &&
      Number(month) === start.getMonth() + 1 &&
      (!year || Number(year) === start.getFullYear());
    if (!correct && !mentioned(match[0])) warnings.add(`Data „${match[0]}” nie zgadza się z datą wydarzenia.`);
  }

  // Dni tygodnia: „w piątek”.
  WEEKDAYS.forEach((forms, index) => {
    if (index === start.getDay()) return;
    const found = content.match(word(forms.join("|")));
    if (found && !mentioned(found[0])) {
      warnings.add(`„${found[0]}” to inny dzień tygodnia niż dzień wydarzenia.`);
    }
  });

  // Godziny: „19:00”, „19.30” po „godz.” oraz „o 19”.
  const minutes = start.getHours() * 60 + start.getMinutes();
  const times = [
    ...content.matchAll(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g),
    ...content.matchAll(/(?:godz(?:\.|inie|ina)?|o)\s+([01]?\d|2[0-3])(?:\.([0-5]\d))?(?![\d:.%]|\s*(?:zł|osób|dni|minut|%))/giu),
  ];
  for (const match of times) {
    const value = Number(match[1]) * 60 + Number(match[2] ?? 0);
    if (value !== minutes && !mentioned(match[0])) {
      warnings.add(`Godzina „${match[0].trim()}” różni się od godziny rozpoczęcia.`);
    }
  }

  // Kwoty i rabaty, których nie ma w opisie wydarzenia.
  for (const match of content.matchAll(/\d+(?:[.,]\d+)?\s*(?:zł|pln|%)/giu)) {
    if (!mentioned(match[0])) warnings.add(`Kwota lub rabat „${match[0]}” nie pochodzi z opisu wydarzenia.`);
  }

  // Linki i profile.
  for (const match of content.matchAll(/(?:https?:\/\/|www\.)\S+|(?<![\w.])@[\w.]{2,}/giu)) {
    if (!mentioned(match[0])) warnings.add(`Link lub profil „${match[0]}” nie pochodzi z opisu wydarzenia.`);
  }

  return [...warnings];
}
