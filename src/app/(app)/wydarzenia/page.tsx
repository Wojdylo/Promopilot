import { PartyPopper, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/common/ui-blocks";
import { EventCard } from "@/components/events/event-card";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requirePageMember } from "@/lib/session";

export const metadata: Metadata = { title: "Wydarzenia" };

export default async function EventsPage() {
  await requirePageMember();
  const events = await db.event.findMany({ orderBy: { startsAt: "asc" }, include: { tasks: { select: { status: true } } } });
  const now = new Date();
  const groups = [
    { title: "Nadchodzące", events: events.filter((event) => event.startsAt >= now) },
    { title: "Zakończone", events: events.filter((event) => event.startsAt < now).reverse() },
  ].filter((group) => group.events.length);

  const add = <Button asChild><Link href="/wydarzenia/nowe"><Plus aria-hidden /> Nowe wydarzenie</Link></Button>;
  return (
    <>
      <PageHeader title="Wydarzenia" action={events.length > 0 && add} />
      {!events.length && (
        <EmptyState icon={PartyPopper} title="Nie ma jeszcze wydarzeń">
          <p>Dodaj pierwsze, a agent zaproponuje plan kampanii i szkice postów.</p>
          {add}
        </EmptyState>
      )}
      <div className="space-y-8">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-3 text-lg font-semibold">{group.title}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.events.map((event) => <EventCard key={event.id} event={event} now={now} />)}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
