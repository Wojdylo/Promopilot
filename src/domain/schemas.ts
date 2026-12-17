import { z } from "zod";
import { TEST_EMAIL } from "@/lib/test-account";
import { CHANNEL_IDS } from "./channels";

/** Schematy danych wpisywanych przez ludzi. Te same reguły działają w formularzu i na serwerze. */

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Uzupełnij pole „${label}”.`).max(max, `„${label}” może mieć najwyżej ${max} znaków.`);

export const eventSchema = z.object({
  name: text("Nazwa", 120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Wybierz datę wydarzenia."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Podaj godzinę, np. 19:00."),
  location: text("Miejsce", 160),
  audience: text("Grupa docelowa", 300),
  goal: text("Cel", 300),
  targetAttendance: z
    .number("Wpisz liczbę.")
    .int("Wpisz liczbę całkowitą.")
    .min(1, "Liczba uczestników musi być większa od zera.")
    .max(100_000, "Ta liczba jest za duża.")
    .nullable(),
  channels: z.array(z.enum(CHANNEL_IDS)).min(1, "Wybierz co najmniej jeden kanał."),
  notes: z.string().trim().max(2000, "Uwagi mogą mieć najwyżej 2000 znaków."),
});
export type EventInput = z.infer<typeof eventSchema>;

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "Do zrobienia",
  IN_PROGRESS: "W trakcie",
  DONE: "Gotowe",
};

export const taskSchema = z.object({
  title: text("Nazwa zadania", 120),
  description: z.string().trim().max(600, "Opis może mieć najwyżej 600 znaków."),
  channel: z.enum(CHANNEL_IDS),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Wybierz termin."),
  assigneeId: z.string().nullable(),
});
export type TaskInput = z.infer<typeof taskSchema>;

export const memberSchema = z.object({
  name: text("Imię i nazwisko", 80),
  // Adres konta testowego nie ma końcówki domeny, więc zwykła reguła by go odrzuciła.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => value === TEST_EMAIL || z.email().safeParse(value).success, "Podaj poprawny adres e-mail."),
  role: z.enum(["ADMIN", "MEMBER"]),
  jobTitle: z.string().trim().max(60, "Funkcja może mieć najwyżej 60 znaków."),
});
export type MemberInput = z.infer<typeof memberSchema>;

/** Propozycja zadania zapisana w planie, zanim człowiek ją zatwierdzi. */
export const proposedTaskSchema = z.object({
  id: z.string(),
  channel: z.enum(CHANNEL_IDS),
  offset: z.number().int(),
  title: z.string(),
  description: z.string(),
});
export type ProposedTask = z.infer<typeof proposedTaskSchema>;

export const planApprovalSchema = z.object({
  planId: z.string(),
  chosenSlogan: text("Hasło", 160),
  tasks: z
    .array(z.object({ id: z.string(), assigneeId: z.string().nullable() }))
    .min(1, "Zostaw w planie co najmniej jedno działanie."),
});
export type PlanApproval = z.infer<typeof planApprovalSchema>;

const count = (label: string) =>
  z.number(`Wpisz liczbę w polu „${label}”.`).int(`„${label}” to musi być liczba całkowita.`).min(0, `„${label}” nie może być ujemne.`).max(10_000_000, `„${label}” to za duża liczba.`);
const hours = z.number("Wpisz liczbę godzin.").min(0, "Liczba godzin nie może być ujemna.").max(1000, "Ta liczba godzin jest za duża.").nullable();

/** Wyniki jednego kanału. Puste pole oznacza brak danych, a nie zero. */
export const channelResultSchema = z.object({
  channel: z.enum(CHANNEL_IDS),
  reach: count("Zasięg").nullable(),
  engagement: count("Reakcje").nullable(),
});
export type ChannelResult = z.infer<typeof channelResultSchema>;

export const reportSchema = z.object({
  attendance: count("Frekwencja"),
  channelResults: z.array(channelResultSchema).max(CHANNEL_IDS.length),
  notes: z.string().trim().max(2000, "Uwagi mogą mieć najwyżej 2000 znaków."),
  hoursWithout: hours,
  hoursWith: hours,
});
export type ReportInput = z.infer<typeof reportSchema>;

export const reportTextSchema = z.object({
  summary: text("Podsumowanie", 1500),
  lessons: z.array(text("Wniosek", 400)).length(3, "Raport ma mieć 3 wnioski."),
});
export type ReportText = z.infer<typeof reportTextSchema>;

/** Pierwszy komunikat błędu z walidacji, gotowy do pokazania użytkownikowi. */
export const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Sprawdź wpisane dane.";
