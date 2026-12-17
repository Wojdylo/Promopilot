import { z } from "zod";
import type { ChannelId } from "@/domain/channels";
import { formatPostDate } from "@/domain/dates";
import type { EventFacts } from "@/domain/fact-check";

/**
 * Format treści dla każdego kanału: czego oczekujemy od modelu i jak składamy z tego gotowy tekst.
 * Termin i miejsce dopisuje kod, dzięki czemu zawsze są prawdziwe.
 */
export interface PostFormat {
  schema: z.ZodType<Record<string, unknown>>;
  instruction: string;
  /** Musi znosić brakujące pola, bo działa też na niedokończonej odpowiedzi. */
  render: (data: Record<string, unknown>, event: EventFacts) => string;
}

const nonEmpty = z.string().trim().min(1);
const hashtags = z.array(nonEmpty).min(3).max(6);

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const paragraphs = (...parts: string[]) => parts.filter(Boolean).join("\n\n");
const bullets = (value: unknown) => list(value).map(str).filter(Boolean).map((item) => `• ${item}`).join("\n");

const tags = (value: unknown) =>
  [...new Set(list(value).map((tag) => str(tag).replace(/[^\p{L}\p{N}_]/gu, "")).filter(Boolean))]
    .map((tag) => `#${tag}`)
    .join(" ");

const DATE_ICON = "📅";
const PLACE_ICON = "📍";

/** Blok z terminem i miejscem wstawiany przez kod. */
const details = (event: EventFacts) => `${DATE_ICON} ${formatPostDate(event.startsAt)}\n${PLACE_ICON} ${event.location}`;

/** Usuwa blok z terminem, zanim treść wróci do modelu do przeredagowania (kod doda go ponownie). */
export const stripDetails = (content: string) =>
  content
    .split("\n")
    .filter((line) => !line.startsWith(DATE_ICON) && !line.startsWith(PLACE_ICON))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const NO_DETAILS = "Nie podawaj daty, godziny ani miejsca, bo zostaną dopisane automatycznie.";

export const POST_FORMATS: Record<ChannelId, PostFormat> = {
  instagram: {
    schema: z.object({ tekst: nonEmpty, hashtagi: hashtags }),
    instruction: `Napisz post na Instagram.
- "tekst": 300-500 znaków. Pierwsze zdanie przyciąga uwagę. 2-4 emoji. Na końcu wezwanie do działania.
- "hashtagi": 3-6 hashtagów pasujących do wydarzenia.
${NO_DETAILS}`,
    render: (data, event) => paragraphs(str(data.tekst), details(event), tags(data.hashtagi)),
  },
  facebook: {
    schema: z.object({ tekst: nonEmpty, hashtagi: z.array(nonEmpty).min(1).max(3) }),
    instruction: `Napisz post na Facebook.
- "tekst": 500-800 znaków w 2-3 akapitach. Wyjaśnij, co się wydarzy i dla kogo. 1-3 emoji. Zakończ pytaniem lub zaproszeniem.
- "hashtagi": 1-3 hashtagi.
${NO_DETAILS}`,
    render: (data, event) => paragraphs(str(data.tekst), details(event), tags(data.hashtagi)),
  },
  tiktok: {
    schema: z.object({
      haczyk: nonEmpty,
      sceny: z.array(z.object({ sekundy: nonEmpty, obraz: nonEmpty, tekst: nonEmpty })).min(3).max(5),
      podpis: nonEmpty,
      hashtagi: hashtags,
    }),
    instruction: `Napisz scenariusz rolki na TikTok i Reels, razem 15-30 sekund.
- "haczyk": pierwsze zdanie, które zatrzyma widza, do 10 słów.
- "sceny": 3-5 scen. "sekundy" to zakres, np. "0-3". "obraz" opisuje, co widać, i da się to nagrać telefonem. "tekst" to napis na ekranie lub kwestia.
- "podpis": opis pod filmem, do 150 znaków.
- "hashtagi": 3-6 hashtagów.
${NO_DETAILS}`,
    render: (data, event) =>
      paragraphs(
        data.haczyk ? `HACZYK: ${str(data.haczyk)}` : "",
        ...list(data.sceny).map((item, index) => {
          const scene = (item ?? {}) as Record<string, unknown>;
          return `SCENA ${index + 1} (${str(scene.sekundy)} s)\nObraz: ${str(scene.obraz)}\nTekst: ${str(scene.tekst)}`;
        }),
        data.podpis ? `OPIS POD FILMEM:\n${str(data.podpis)}` : "",
        details(event),
        tags(data.hashtagi),
      ),
  },
  email: {
    schema: z.object({ temat: nonEmpty, powitanie: nonEmpty, tresc: nonEmpty, zakonczenie: nonEmpty }),
    instruction: `Napisz mail z zaproszeniem dla grupy docelowej wydarzenia.
- "temat": do 60 znaków, konkretny, bez wielkich liter i wykrzykników.
- "powitanie": krótkie, bez imienia, np. "Cześć!".
- "tresc": 400-700 znaków w 2-3 akapitach. Najpierw najważniejsze: co to jest i dlaczego warto przyjść.
- "zakonczenie": jedno zdanie z zaproszeniem.
${NO_DETAILS}`,
    render: (data, event) =>
      paragraphs(
        data.temat ? `Temat: ${str(data.temat)}` : "",
        str(data.powitanie),
        str(data.tresc),
        details(event),
        str(data.zakonczenie),
      ),
  },
  poster: {
    schema: z.object({
      naglowek: nonEmpty,
      podtytul: nonEmpty,
      nastroj: nonEmpty,
      grafika: nonEmpty,
      wskazowki: z.array(nonEmpty).min(2).max(4),
    }),
    instruction: `Przygotuj brief dla grafika do plakatu A3.
- "naglowek": główny napis na plakacie, do 6 słów.
- "podtytul": uzupełnienie nagłówka, do 12 słów.
- "nastroj": styl i klimat w 1-2 zdaniach.
- "grafika": co ma być głównym motywem, 1-2 zdania.
- "wskazowki": 2-4 krótkie wskazówki dotyczące układu i czytelności.
${NO_DETAILS}`,
    render: (data, event) =>
      paragraphs(
        "BRIEF: PLAKAT A3",
        data.naglowek ? `Nagłówek: ${str(data.naglowek)}` : "",
        data.podtytul ? `Podtytuł: ${str(data.podtytul)}` : "",
        `Informacje na plakacie:\n${details(event)}`,
        data.nastroj ? `Nastrój: ${str(data.nastroj)}` : "",
        data.grafika ? `Główny motyw: ${str(data.grafika)}` : "",
        list(data.wskazowki).length ? `Wskazówki:\n${bullets(data.wskazowki)}` : "",
        "Zostaw miejsce na logo organizatora.",
      ),
  },
  screen: {
    schema: z.object({ naglowek: nonEmpty, tekst: nonEmpty }),
    instruction: `Napisz slajd na ekrany informacyjne. Ludzie czytają go w biegu, z kilku metrów.
- "naglowek": do 6 słów.
- "tekst": jedno zdanie, do 12 słów.
${NO_DETAILS}`,
    render: (data, event) => paragraphs(str(data.naglowek).toUpperCase(), str(data.tekst), details(event)),
  },
};
