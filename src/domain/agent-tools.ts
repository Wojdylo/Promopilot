import { z } from "zod";
import type { AgentTool } from "@/agent/chat";
import { UserFacingError } from "@/agent/errors";
import { eventBrief } from "@/agent/event-brief";
import { db } from "@/lib/db";
import { CHANNELS, CHANNEL_IDS, isChannelId, parseChannels } from "./channels";
import { daysBetween, formatDate, formatDateTime, formatDay, toDateInput } from "./dates";
import { getPlans } from "./plans";
import { createPostDraft } from "./posts";
import { createProposal, type NewProposal } from "./proposals";
import { getLessons } from "./reports";
import { firstIssue, TASK_STATUSES, TASK_STATUS_LABELS, taskSchema, type TaskStatus } from "./schemas";

/**
 * Narzędzia agenta. Korzysta z nich czat w aplikacji i serwer MCP.
 * Odczyt działa od razu, a zmiany w zadaniach tworzą tylko propozycję do zatwierdzenia.
 */
export interface ToolContext {
  memberId: string;
  /** Wydarzenie otwarte na ekranie; używane, gdy model nie poda innego. */
  eventId: string | null;
  onProposal?: (id: string) => void;
}

interface ToolDefinition<S extends z.ZodObject> {
  name: string;
  description: string;
  /** Komunikat pokazywany na żywo w czacie. */
  status: string;
  schema: S;
  run: (args: z.infer<S>, context: ToolContext) => Promise<string>;
}

/** Pilnuje typów argumentów w definicji, a na zewnątrz pokazuje wspólny typ listy. */
const define = <S extends z.ZodObject>(definition: ToolDefinition<S>) => definition as unknown as ToolDefinition<z.ZodObject>;

const eventRef = z.string().optional().describe("Nazwa wydarzenia. Pomiń, jeśli chodzi o otwarte wydarzenie.");
const dayField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datę podaj jako RRRR-MM-DD.").describe("Data w formacie RRRR-MM-DD");
const personRef = z.string().describe('Imię i nazwisko z listy osób albo "ja"');

const bullets = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
const statusLabel = (status: string) => TASK_STATUS_LABELS[status as TaskStatus] ?? status;

/** Szuka po identyfikatorze, pełnej nazwie, a na końcu po fragmencie, bo małe modele często skracają nazwy. */
function pick<T extends { id: string }>(items: T[], ref: string, nameOf: (item: T) => string, what: string): T {
  const wanted = ref.trim().toLowerCase();
  const exact = items.filter((item) => item.id === ref || nameOf(item).toLowerCase() === wanted);
  const found = exact.length ? exact : items.filter((item) => nameOf(item).toLowerCase().includes(wanted));
  if (found.length === 1) return found[0];
  const options = (found.length ? found : items).slice(0, 8).map(nameOf).join("; ") || "brak";
  throw new UserFacingError(
    found.length
      ? `„${ref}” pasuje do kilku pozycji (${what}): ${options}. Zapytaj, o którą chodzi.`
      : `Nie ma „${ref}” (${what}). Dostępne: ${options}.`,
  );
}

async function resolveEvent(ref: string | undefined, context: ToolContext) {
  const wanted = ref || context.eventId;
  if (!wanted) throw new UserFacingError("Nie wiem, o które wydarzenie chodzi. Zapytaj użytkownika.");
  return pick(await db.event.findMany({ orderBy: { startsAt: "desc" } }), wanted, (event) => event.name, "wydarzenia");
}

async function resolvePerson(ref: string, context: ToolContext) {
  const members = await db.member.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  return pick(members, ref.trim().toLowerCase() === "ja" ? context.memberId : ref, (member) => member.name, "osoby");
}

/** Sprawdza dane tymi samymi regułami, co formularz zadania. */
function checkTask(input: unknown) {
  const result = taskSchema.safeParse(input);
  if (!result.success) throw new UserFacingError(firstIssue(result.error));
  return result.data;
}

function assertNotPast(day: string) {
  const today = toDateInput(new Date());
  if (day < today) throw new UserFacingError(`Termin ${day} już minął. Dzisiaj jest ${today}.`);
}

async function propose(context: ToolContext, data: Omit<NewProposal, "memberId">): Promise<string> {
  const proposal = await createProposal({ ...data, memberId: context.memberId });
  context.onProposal?.(proposal.id);
  return `Propozycja czeka na zatwierdzenie w aplikacji. Zmiana NIE jest jeszcze wykonana.\n${data.title}\n${data.preview.join("\n")}`;
}

export const AGENT_TOOLS = [
  define({
    name: "lista_wydarzen",
    description: "Lista wydarzeń zespołu z terminami.",
    status: "Sprawdzam wydarzenia…",
    schema: z.object({}),
    run: async () => {
      const events = await db.event.findMany({ orderBy: { startsAt: "desc" }, take: 15 });
      const now = new Date();
      return bullets(
        events.map((event) => {
          const days = daysBetween(now, event.startsAt);
          return `${event.name}: ${formatDateTime(event.startsAt)} (${days < 0 ? "odbyło się" : `za ${days} dni`})`;
        }),
        "Nie ma jeszcze żadnych wydarzeń.",
      );
    },
  }),
  define({
    name: "szczegoly_wydarzenia",
    description: "Opis wydarzenia, kanały promocji i zatwierdzone hasło.",
    status: "Czytam opis wydarzenia…",
    schema: z.object({ wydarzenie: eventRef }),
    run: async ({ wydarzenie }, context) => {
      const event = await resolveEvent(wydarzenie, context);
      const { approved } = await getPlans(event.id);
      const channels = parseChannels(event.channels).map((id) => CHANNELS[id].label).join(", ");
      return `${eventBrief(event)}\nKanały: ${channels}\nHasło: ${approved?.chosenSlogan ?? "plan nie jest jeszcze zatwierdzony"}`;
    },
  }),
  define({
    name: "lista_zadan",
    description: "Zadania z harmonogramu: termin, status i osoba.",
    status: "Sprawdzam zadania…",
    schema: z.object({
      wydarzenie: eventRef,
      tylko_moje: z.boolean().optional().describe("true, gdy użytkownik pyta o swoje zadania"),
      niegotowe: z.boolean().optional().describe("true, gdy pomijamy zadania gotowe"),
    }),
    run: async ({ wydarzenie, tylko_moje, niegotowe }, context) => {
      const event = wydarzenie || context.eventId ? await resolveEvent(wydarzenie, context) : null;
      const tasks = await db.task.findMany({
        where: {
          eventId: event?.id,
          assigneeId: tylko_moje ? context.memberId : undefined,
          status: niegotowe ? { not: "DONE" } : undefined,
        },
        orderBy: { dueAt: "asc" },
        take: 30,
        include: { assignee: true, event: true },
      });
      return bullets(
        tasks.map((task) =>
          [task.title, task.event.name, `termin ${toDateInput(task.dueAt)}`, statusLabel(task.status), task.assignee?.name ?? "nieprzypisane"].join(" | "),
        ),
        "Brak zadań.",
      );
    },
  }),
  define({
    name: "lista_postow",
    description: "Szkice i zatwierdzone posty wydarzenia.",
    status: "Przeglądam posty…",
    schema: z.object({ wydarzenie: eventRef }),
    run: async ({ wydarzenie }, context) => {
      const event = await resolveEvent(wydarzenie, context);
      const posts = await db.post.findMany({
        where: { eventId: event.id },
        include: { versions: { orderBy: { number: "desc" }, take: 1 } },
      });
      return bullets(
        posts.map((post) => {
          const label = isChannelId(post.channel) ? CHANNELS[post.channel].material : post.channel;
          const start = post.versions[0]?.content.replace(/\s+/g, " ").slice(0, 160);
          return `${label} (${post.status === "APPROVED" ? "zatwierdzony" : "szkic"}): ${start}`;
        }),
        "Nie ma jeszcze postów.",
      );
    },
  }),
  define({
    name: "wnioski_z_raportow",
    description: "Wnioski z raportów po poprzednich wydarzeniach.",
    status: "Czytam wnioski z raportów…",
    schema: z.object({}),
    run: async (_args, context) => bullets(await getLessons(context.eventId ?? undefined), "Nie ma jeszcze zatwierdzonych raportów."),
  }),
  define({
    name: "lista_osob",
    description: "Członkowie zespołu, którym można przypisać zadanie.",
    status: "Sprawdzam skład zespołu…",
    schema: z.object({}),
    run: async () => {
      const members = await db.member.findMany({ where: { active: true }, orderBy: { name: "asc" } });
      return bullets(members.map((member) => `${member.name}${member.jobTitle ? ` (${member.jobTitle})` : ""}`), "Lista jest pusta.");
    },
  }),
  define({
    name: "napisz_post",
    description: "Tworzy i zapisuje szkic treści dla jednego kanału. Niczego nie publikuje.",
    status: "Tworzę szkic posta…",
    schema: z.object({ wydarzenie: eventRef, kanal: z.enum(CHANNEL_IDS) }),
    run: async ({ wydarzenie, kanal }, context) => {
      const event = await resolveEvent(wydarzenie, context);
      const post = await createPostDraft({ eventId: event.id, memberId: context.memberId }, kanal);
      const version = await db.postVersion.findFirst({ where: { postId: post.id } });
      return `Szkic jest zapisany w zakładce Posty wydarzenia „${event.name}”. Treść:\n${version?.content ?? ""}`;
    },
  }),
  define({
    name: "dodaj_zadanie",
    description: "Proponuje nowe zadanie. Człowiek musi je zatwierdzić.",
    status: "Przygotowuję propozycję zadania…",
    schema: z.object({
      wydarzenie: eventRef,
      tytul: z.string().describe("Krótka nazwa zadania"),
      opis: z.string().optional(),
      kanal: z.enum(CHANNEL_IDS),
      data: dayField,
      osoba: personRef.optional(),
    }),
    run: async ({ wydarzenie, tytul, opis, kanal, data, osoba }, context) => {
      const event = await resolveEvent(wydarzenie, context);
      const assignee = osoba ? await resolvePerson(osoba, context) : null;
      assertNotPast(data);
      const input = checkTask({ title: tytul, description: opis ?? "", channel: kanal, date: data, assigneeId: assignee?.id ?? null });
      return propose(context, {
        eventId: event.id,
        payload: { kind: "CREATE_TASK", eventId: event.id, input },
        title: `Nowe zadanie: ${input.title}`,
        preview: [
          `Wydarzenie: ${event.name}`,
          `Kanał: ${CHANNELS[kanal].label}`,
          `Termin: ${formatDay(input.date)}`,
          `Osoba: ${assignee?.name ?? "nieprzypisane"}`,
          ...(input.description ? [`Opis: ${input.description}`] : []),
        ],
      });
    },
  }),
  define({
    name: "zmien_zadanie",
    description: "Proponuje zmianę terminu, osoby lub statusu zadania. Człowiek musi ją zatwierdzić.",
    status: "Przygotowuję propozycję zmiany…",
    schema: z.object({
      wydarzenie: eventRef,
      zadanie: z.string().describe("Nazwa istniejącego zadania"),
      data: dayField.optional(),
      osoba: personRef.optional(),
      status: z.enum(TASK_STATUSES).optional().describe("TODO = do zrobienia, IN_PROGRESS = w trakcie, DONE = gotowe"),
    }),
    run: async ({ wydarzenie, zadanie, data, osoba, status }, context) => {
      const event = await resolveEvent(wydarzenie, context);
      const tasks = await db.task.findMany({ where: { eventId: event.id }, include: { assignee: true } });
      const task = pick(tasks, zadanie, (item) => item.title, "zadania");
      const assignee = osoba ? await resolvePerson(osoba, context) : task.assignee;
      if (data) assertNotPast(data);

      const before = toDateInput(task.dueAt);
      const input = checkTask({
        title: task.title,
        description: task.description,
        channel: task.channel,
        date: data ?? before,
        assigneeId: assignee?.id ?? null,
      });
      const newStatus = status ?? (task.status as TaskStatus);
      const changes = [
        input.date !== before && `Termin: ${formatDay(before)} → ${formatDay(input.date)}`,
        input.assigneeId !== task.assigneeId && `Osoba: ${task.assignee?.name ?? "nieprzypisane"} → ${assignee?.name}`,
        newStatus !== task.status && `Status: ${statusLabel(task.status)} → ${statusLabel(newStatus)}`,
      ].filter((change): change is string => Boolean(change));
      if (!changes.length) throw new UserFacingError("Taka propozycja niczego nie zmienia. Zapytaj, co dokładnie poprawić.");

      return propose(context, {
        eventId: event.id,
        payload: { kind: "UPDATE_TASK", taskId: task.id, input, status: newStatus },
        title: `Zmiana zadania: ${task.title}`,
        preview: changes,
      });
    },
  }),
];

/** Łączy narzędzia z osobą i wydarzeniem oraz sprawdza argumenty podane przez model. */
export const bindTools = (context: ToolContext): AgentTool[] =>
  AGENT_TOOLS.map(({ name, description, status, schema, run }) => ({
    name,
    description,
    status,
    parameters: z.toJSONSchema(schema, { io: "input", override: ({ jsonSchema }) => void delete jsonSchema.$schema }),
    run: async (args) => {
      // Modele czasem wpisują null albo pusty tekst zamiast pominąć pole.
      const given = Object.entries((args ?? {}) as Record<string, unknown>).filter(([, value]) => value !== null && value !== "");
      const parsed = schema.safeParse(Object.fromEntries(given));
      if (!parsed.success) throw new UserFacingError(`Złe argumenty: ${z.prettifyError(parsed.error)}`);
      return run(parsed.data, context);
    },
  }));

/** Opis „dzisiaj” dla modelu, który sam nie zna daty. */
export const todayLine = (now = new Date()) => `Dzisiaj jest ${formatDate(now)} (${toDateInput(now)}).`;
