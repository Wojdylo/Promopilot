import { CheckCircle2, History, PartyPopper, Plus } from "lucide-react";
import Link from "next/link";
import { ProposalCard } from "@/components/agent/proposal-card";
import { EmptyState, PageHeader, Section } from "@/components/common/ui-blocks";
import { EventCard } from "@/components/events/event-card";
import { TaskRow } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import { currentWeek, formatDate, formatShortDate, toDateInput } from "@/domain/dates";
import { getPendingProposals } from "@/domain/proposals";
import { db } from "@/lib/db";
import { requirePageMember } from "@/lib/session";

export default async function DashboardPage() {
  const member = await requirePageMember();
  const now = new Date();
  const [events, tasks, unreported, activities, proposals] = await Promise.all([
    db.event.findMany({ where: { startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 3, include: { tasks: { select: { status: true } } } }),
    // Zadania z tego tygodnia i wszystkie zaległe.
    db.task.findMany({
      where: { assigneeId: member.id, status: { not: "DONE" }, dueAt: { lte: currentWeek(now).end } },
      orderBy: { dueAt: "asc" },
      include: { event: { select: { id: true, name: true } }, assignee: { select: { name: true } } },
    }),
    db.event.findMany({ where: { startsAt: { lt: now }, report: null }, orderBy: { startsAt: "desc" }, take: 3 }),
    db.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { member: { select: { name: true } }, event: { select: { id: true, name: true } } },
    }),
    getPendingProposals(member.id),
  ]);
  const today = toDateInput(now);

  return (
    <>
      <PageHeader
        title={`Cześć, ${member.name.split(" ")[0]}!`}
        description={formatDate(now)}
        action={<Button asChild><Link href="/wydarzenia/nowe"><Plus aria-hidden /> Nowe wydarzenie</Link></Button>}
      />
      <div className="space-y-6">
        {proposals.length > 0 && (
          <Section title="Czeka na Twoją decyzję">
            <div className="grid gap-3 md:grid-cols-2">{proposals.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />)}</div>
          </Section>
        )}

        <section>
          <h2 className="mb-3 text-lg font-semibold">Nadchodzące wydarzenia</h2>
          {events.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map((event) => <EventCard key={event.id} event={event} now={now} />)}</div>
          ) : (
            <EmptyState icon={PartyPopper} title="Nic nie ma w planach"><p>Dodaj wydarzenie, a agent zaproponuje plan kampanii.</p></EmptyState>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
          <Section
            title="Moje zadania na ten tydzień"
            action={<Button asChild variant="link" className="h-auto px-0"><Link href="/harmonogram?moje=1">Wszystkie moje</Link></Button>}
          >
            {tasks.length ? (
              <ul className="space-y-3">{tasks.map((task) => <TaskRow key={task.id} task={task} today={today} />)}</ul>
            ) : (
              <EmptyState icon={CheckCircle2} title="Na ten tydzień nic nie zostało"><p>Zadania pojawią się tu, gdy ktoś przypisze je do Ciebie w planie kampanii.</p></EmptyState>
            )}
          </Section>

          <div className="space-y-6">
            {unreported.length > 0 && (
              <Section title="Uzupełnij wyniki">
                <ul className="space-y-2">
                  {unreported.map((event) => (
                    <li key={event.id}>
                      <Link href={`/wydarzenia/${event.id}?karta=raport`} className="font-medium text-link underline-offset-4 hover:underline">{event.name}</Link>
                      <span className="block text-sm text-muted-foreground">{formatDate(event.startsAt)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            <Section title="Ostatnie aktywności">
              {activities.length ? (
                <ol className="space-y-3 text-sm">
                  {activities.map((activity) => (
                    <li key={activity.id}>
                      <p className="break-words">{activity.summary}</p>
                      <p className="text-muted-foreground">
                        {[activity.member?.name, activity.event?.name, formatShortDate(activity.createdAt)].filter(Boolean).join(", ")}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState icon={History} title="Jeszcze nic się nie działo" />
              )}
            </Section>
          </div>
        </div>
      </div>
    </>
  );
}
