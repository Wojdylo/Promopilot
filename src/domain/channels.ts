/**
 * Kanały promocji. Jedno miejsce z nazwami, wskazówkami dla modelu i limitami,
 * z którego korzystają formularze, plan kampanii i generator postów.
 */
export const CHANNEL_IDS = ["instagram", "facebook", "tiktok", "email", "poster", "screen"] as const;

export type ChannelId = (typeof CHANNEL_IDS)[number];

export interface Channel {
  id: ChannelId;
  label: string;
  /** Nazwa materiału, który powstaje dla kanału. */
  material: string;
  /** Wskazówka dla modelu przy układaniu działań. */
  planHint: string;
}

export const CHANNELS: Record<ChannelId, Channel> = {
  instagram: {
    id: "instagram",
    label: "Instagram",
    material: "Post na Instagram",
    planHint:
      "zapowiedź ok. 18 dni przed, post ze szczegółami ok. 10 dni przed, relacja z odliczaniem 1-2 dni przed, podziękowanie 1-2 dni po",
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    material: "Post na Facebook",
    planHint:
      "utworzenie wydarzenia ok. 20 dni przed, post z programem ok. 10 dni przed, przypomnienie 2 dni przed, album zdjęć 2-3 dni po",
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok / Reels",
    material: "Scenariusz rolki",
    planHint:
      "nagranie zapowiedzi ok. 14 dni przed, rolka zza kulis ok. 5 dni przed, krótka relacja 1-2 dni po",
  },
  email: {
    id: "email",
    label: "Mail",
    material: "Mail",
    planHint: "wysyłka zaproszenia ok. 10 dni przed, krótkie przypomnienie 1-2 dni przed",
  },
  poster: {
    id: "poster",
    label: "Plakaty",
    material: "Brief dla grafika",
    planHint:
      "brief dla grafika ok. 20 dni przed, druk ok. 15 dni przed, rozwieszenie ok. 13 dni przed, zdjęcie plakatów 1-3 dni po",
  },
  screen: {
    id: "screen",
    label: "Ekrany informacyjne",
    material: "Slajd na ekrany",
    planHint: "zgłoszenie slajdu ok. 12 dni przed, emisja ok. 7 dni przed",
  },
};

export const isChannelId = (value: unknown): value is ChannelId =>
  typeof value === "string" && (CHANNEL_IDS as readonly string[]).includes(value);

/** Bezpieczny odczyt listy kanałów z kolumny JSON. */
export const parseChannels = (value: unknown): ChannelId[] =>
  Array.isArray(value) ? value.filter(isChannelId) : [];
