import { db } from "@/lib/db";
import { fromWarsawInput, shiftDay, toDateInput } from "./dates";

/** Dni zapisujemy jako „2026-05-14”: łatwo je porównać, przesunąć i wstawić do adresu strony. */
export type CalendarView = "miesiac" | "tydzien";

const daysSinceMonday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
const monday = (day: string) => shiftDay(day, -daysSinceMonday(day));
const monthOf = (day: string) => day.slice(0, 7);

/** Dni widoczne w kalendarzu: jeden tydzień albo pełne tygodnie obejmujące miesiąc. */
export function visibleDays(view: CalendarView, day: string): string[] {
  const week = (start: string) => Array.from({ length: 7 }, (_, index) => shiftDay(start, index));
  if (view === "tydzien") return week(monday(day));
  const days: string[] = [];
  for (let start = monday(`${monthOf(day)}-01`); !days.length || monthOf(start) === monthOf(day); start = shiftDay(start, 7)) {
    days.push(...week(start));
  }
  return days;
}

/** Dzień, od którego zaczyna się poprzedni lub następny okres. */
export function movePeriod(view: CalendarView, day: string, direction: 1 | -1): string {
  if (view === "tydzien") return shiftDay(day, 7 * direction);
  const date = new Date(`${monthOf(day)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + direction);
  return date.toISOString().slice(0, 10);
}

/** Zadania i wydarzenia z podanych dni, pogrupowane według dnia w czasie polskim. */
export async function getCalendar(days: string[], assigneeId?: string) {
  const range = {
    gte: fromWarsawInput(days[0], "00:00"),
    lt: fromWarsawInput(shiftDay(days[days.length - 1], 1), "00:00"),
  };
  const [tasks, events] = await Promise.all([
    db.task.findMany({
      where: { dueAt: range, assigneeId },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      include: { event: { select: { name: true } }, assignee: { select: { name: true } } },
    }),
    db.event.findMany({ where: { startsAt: range }, orderBy: { startsAt: "asc" } }),
  ]);
  return days.map((day) => ({
    day,
    tasks: tasks.filter((task) => toDateInput(task.dueAt) === day),
    events: events.filter((event) => toDateInput(event.startsAt) === day),
  }));
}

export type CalendarDay = Awaited<ReturnType<typeof getCalendar>>[number];
