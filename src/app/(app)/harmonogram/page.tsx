import { CalendarRange, ChevronLeft, ChevronRight, Download, PartyPopper } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CHANNEL_COLORS, CHANNEL_ICONS, ChannelBadge, EmptyState, PageHeader } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { getCalendar, movePeriod, visibleDays, type CalendarDay, type CalendarView } from "@/domain/calendar";
import { CHANNEL_IDS, isChannelId } from "@/domain/channels";
import { formatDate, formatMonth, formatWeekday, fromWarsawInput, toDateInput, toTimeInput } from "@/domain/dates";
import { requirePageMember } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Harmonogram" };

const WEEKDAYS = ["pon.", "wt.", "śr.", "czw.", "pt.", "sob.", "niedz."];
/** Południe, żeby dzień był ten sam niezależnie od zmiany czasu. */
const noon = (day: string) => fromWarsawInput(day, "12:00");
const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export default async function SchedulePage({ searchParams }: PageProps<"/harmonogram">) {
  const member = await requirePageMember();
  const query = await searchParams;
  const today = toDateInput(new Date());
  const view: CalendarView = query.widok === "tydzien" ? "tydzien" : "miesiac";
  const day = isDay(query.dzien) ? query.dzien : today;
  const mine = query.moje === "1";

  const days = await getCalendar(visibleDays(view, day), mine ? member.id : undefined);
  const inPeriod = (item: CalendarDay) => view === "tydzien" || item.day.startsWith(day.slice(0, 7));
  const busy = days.filter((item) => inPeriod(item) && (item.tasks.length || item.events.length));

  const link = (change: { widok?: CalendarView; dzien?: string; moje?: boolean }) => {
    const next = { widok: view, dzien: day, moje: mine, ...change };
    return `/harmonogram?widok=${next.widok}&dzien=${next.dzien}${next.moje ? "&moje=1" : ""}`;
  };
  const title = view === "miesiac" ? formatMonth(noon(day)) : `${formatDate(noon(days[0].day))} – ${formatDate(noon(days[6].day))}`;
  const toggle = (active: boolean) => cn("h-9 rounded-md px-3", active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground");

  return (
    <>
      <PageHeader
        title="Harmonogram"
        description="Zadania ze wszystkich wydarzeń."
        action={
          <Button asChild variant="outline">
            <a href={`/api/calendar${mine ? "?moje=1" : ""}`} download><Download aria-hidden /> Pobierz .ics{mine && " (moje)"}</a>
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon"><Link href={link({ dzien: movePeriod(view, day, -1) })} aria-label="Wcześniej"><ChevronLeft aria-hidden /></Link></Button>
          <Button asChild variant="outline" size="icon"><Link href={link({ dzien: movePeriod(view, day, 1) })} aria-label="Później"><ChevronRight aria-hidden /></Link></Button>
          <h2 className="ml-2 text-lg font-semibold first-letter:uppercase" aria-live="polite">{title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="ghost"><Link href={link({ dzien: today })}>Dzisiaj</Link></Button>
          <Button asChild variant={mine ? "default" : "outline"}>
            <Link href={link({ moje: !mine })} aria-current={mine ? "true" : undefined}>Moje zadania</Link>
          </Button>
          <div role="group" aria-label="Widok" className="flex rounded-lg bg-muted p-0.5">
            <Button asChild variant="ghost" className={toggle(view === "miesiac")}><Link href={link({ widok: "miesiac" })} aria-current={view === "miesiac" ? "true" : undefined}>Miesiąc</Link></Button>
            <Button asChild variant="ghost" className={toggle(view === "tydzien")}><Link href={link({ widok: "tydzien" })} aria-current={view === "tydzien" ? "true" : undefined}>Tydzień</Link></Button>
          </div>
        </div>
      </div>

      {/* Na szerokim ekranie siatka, na telefonie czytelna lista dni. */}
      <div className="hidden overflow-hidden rounded-2xl border bg-card shadow-sm md:block">
        <div aria-hidden className="grid grid-cols-7 border-b bg-muted text-center text-sm font-medium text-muted-foreground">
          {WEEKDAYS.map((name) => <div key={name} className="py-2">{name}</div>)}
        </div>
        <ol className="grid grid-cols-7">
          {days.map((item, index) => (
            <li
              key={item.day}
              className={cn(
                "min-w-0 space-y-1 border-b p-1.5",
                index % 7 < 6 && "border-r",
                view === "tydzien" ? "min-h-80" : "min-h-28",
                !inPeriod(item) && "bg-muted/60",
              )}
            >
              <p className="text-sm">
                <span className="sr-only">{formatDate(noon(item.day))}</span>
                <span aria-hidden className={cn("inline-grid size-7 place-items-center rounded-full", item.day === today && "bg-primary font-semibold text-primary-foreground")}>
                  {Number(item.day.slice(8))}
                </span>
              </p>
              <DayItems item={item} compact />
            </li>
          ))}
        </ol>
      </div>
      <ol className="space-y-5 md:hidden">
        {busy.map((item) => (
          <li key={item.day} className="space-y-2">
            <h3 className={cn("font-semibold first-letter:uppercase", item.day === today && "text-link")}>
              {formatWeekday(noon(item.day))}{item.day === today && " (dzisiaj)"}
            </h3>
            <DayItems item={item} />
          </li>
        ))}
      </ol>
      {!busy.length && (
        <div className="mt-4">
          <EmptyState icon={CalendarRange} title="W tym okresie nic nie ma">
            <p>{mine ? "Nie masz tu przypisanych zadań. Wyłącz filtr, żeby zobaczyć zadania innych." : "Zadania pojawią się tu po zatwierdzeniu planu kampanii."}</p>
          </EmptyState>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Kolory kanałów" role="group">
        {CHANNEL_IDS.map((id) => <ChannelBadge key={id} channel={id} />)}
      </div>
    </>
  );
}

function DayItems({ item, compact }: { item: CalendarDay; compact?: boolean }) {
  const base = cn("flex items-start gap-1.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/60", compact ? "px-1.5 py-1 text-xs" : "px-3 py-2.5 text-sm");
  return (
    <ul className="space-y-1">
      {item.events.map((event) => (
        <li key={event.id}>
          <Link href={`/wydarzenia/${event.id}`} className={cn(base, "bg-primary font-semibold text-primary-foreground")}>
            <PartyPopper aria-hidden className="mt-px size-3.5 shrink-0" />
            <span className="min-w-0 break-words">{toTimeInput(event.startsAt)} {event.name}</span>
          </Link>
        </li>
      ))}
      {item.tasks.map((task) => {
        const Icon = isChannelId(task.channel) ? CHANNEL_ICONS[task.channel] : CalendarRange;
        return (
          <li key={task.id}>
            <Link
              href={`/wydarzenia/${task.eventId}?karta=zadania`}
              title={`${task.title}, ${task.event.name}, ${task.assignee?.name ?? "nieprzypisane"}`}
              className={cn(base, isChannelId(task.channel) && CHANNEL_COLORS[task.channel])}
            >
              <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
              <span className="min-w-0 break-words">
                <span className={cn(task.status === "DONE" && "line-through")}>{task.title}</span>
                {task.status === "DONE" && <span className="sr-only"> (gotowe)</span>}
                {!compact && <span className="block text-xs">{task.event.name}, {task.assignee?.name ?? "nieprzypisane"}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
