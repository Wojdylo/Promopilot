import { CalendarDays, MapPin } from "lucide-react";
import Link from "next/link";
import { Progress } from "@/components/ui/progress";
import { daysBetween, formatDateTime } from "@/domain/dates";

interface EventCardProps {
  event: { id: string; name: string; startsAt: Date; location: string; isDemo: boolean; tasks: { status: string }[] };
  now: Date;
}

function countdown(days: number): string {
  if (days < 0) return "zakończone";
  if (days === 0) return "dzisiaj";
  return days === 1 ? "jutro" : `za ${days} dni`;
}

export function EventCard({ event, now }: EventCardProps) {
  const done = event.tasks.filter((task) => task.status === "DONE").length;
  const total = event.tasks.length;
  return (
    <Link
      href={`/wydarzenia/${event.id}`}
      className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/60"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-balance">{event.name}</h3>
        <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-secondary-foreground">
          {countdown(daysBetween(now, event.startsAt))}
        </span>
      </div>
      <div className="space-y-1 text-sm text-muted-foreground">
        <p className="flex items-center gap-2"><CalendarDays aria-hidden className="size-4 shrink-0" />{formatDateTime(event.startsAt)}</p>
        <p className="flex items-center gap-2"><MapPin aria-hidden className="size-4 shrink-0" />{event.location}</p>
      </div>
      <div className="mt-auto space-y-1.5 pt-2">
        {total > 0 && <Progress value={(done / total) * 100} aria-label={`Postęp zadań: ${done} z ${total}`} />}
        <p className="text-sm text-muted-foreground">
          {total ? `Gotowe zadania: ${done} z ${total}` : "Plan jeszcze nie jest zatwierdzony"}
          {event.isDemo && " · dane przykładowe"}
        </p>
      </div>
    </Link>
  );
}
