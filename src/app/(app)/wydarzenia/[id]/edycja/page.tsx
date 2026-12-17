import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common/ui-blocks";
import { EventForm } from "@/components/events/event-form";
import { parseChannels } from "@/domain/channels";
import { toDateInput, toTimeInput } from "@/domain/dates";
import { db } from "@/lib/db";
import { requirePageMember } from "@/lib/session";

export const metadata: Metadata = { title: "Edycja wydarzenia" };

export default async function EditEventPage({ params }: PageProps<"/wydarzenia/[id]/edycja">) {
  await requirePageMember();
  const { id } = await params;
  const event = await db.event.findUnique({ where: { id } });
  if (!event) notFound();
  return (
    <>
      <PageHeader title="Edycja wydarzenia" description="Gdy zmienisz datę, niewykonane zadania przesuną się razem z wydarzeniem." />
      <EventForm
        eventId={id}
        initial={{
          name: event.name,
          date: toDateInput(event.startsAt),
          time: toTimeInput(event.startsAt),
          location: event.location,
          audience: event.audience,
          goal: event.goal,
          targetAttendance: event.targetAttendance,
          channels: parseChannels(event.channels),
          notes: event.notes,
        }}
      />
    </>
  );
}
