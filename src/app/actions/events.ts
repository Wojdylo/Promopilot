"use server";

import { z } from "zod";
import { createEvent, deleteEvent, updateEvent } from "@/domain/events";
import { eventSchema, type EventInput } from "@/domain/schemas";
import { runAction } from "@/lib/action";

export async function createEventAction(input: EventInput) {
  return runAction(input, {
    schema: eventSchema,
    run: async (data, member) => ({ id: (await createEvent(data, member.id)).id }),
  });
}

export async function updateEventAction(id: string, input: EventInput) {
  return runAction(
    { id, input },
    {
      schema: z.object({ id: z.string(), input: eventSchema }),
      run: (data, member) => updateEvent(data.id, data.input, member.id),
    },
  );
}

export async function deleteEventAction(id: string) {
  return runAction(id, {
    schema: z.string(),
    adminOnly: true,
    run: (data, member) => deleteEvent(data, member.id),
  });
}
