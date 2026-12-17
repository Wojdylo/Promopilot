import type { Metadata } from "next";
import { PageHeader } from "@/components/common/ui-blocks";
import { EventForm } from "@/components/events/event-form";
import { requirePageMember } from "@/lib/session";

export const metadata: Metadata = { title: "Nowe wydarzenie" };

export default async function NewEventPage() {
  await requirePageMember();
  return (
    <>
      <PageHeader title="Nowe wydarzenie" description="Po zapisaniu agent zaproponuje plan kampanii." />
      <EventForm />
    </>
  );
}
