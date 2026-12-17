import { z } from "zod";
import { UserFacingError } from "@/agent/errors";
import { getLlm } from "@/agent/llm";
import { generatePlan } from "@/agent/plan";
import { db } from "@/lib/db";
import { plural } from "@/lib/plural";
import { logActivity } from "./activity";
import { parseChannels } from "./channels";
import { offsetToDueDate, planningWindow } from "./dates";
import { getEventOrThrow } from "./events";
import { trackGeneration } from "./generations";
import { proposedTaskSchema, type PlanApproval } from "./schemas";
import { getLessons } from "./reports";
import { getSettings } from "./settings";

const stringList = (value: unknown) => z.array(z.string()).catch([]).parse(value);
export const parseProposedTasks = (value: unknown) => z.array(proposedTaskSchema).catch([]).parse(value);

export const getPlans = async (eventId: string) => {
  const plans = await db.campaignPlan.findMany({
    where: { eventId, status: { in: ["PROPOSED", "APPROVED"] } },
    orderBy: { createdAt: "desc" },
  });
  const read = (status: string) => {
    const plan = plans.find((item) => item.status === status);
    return plan
      ? {
          ...plan,
          slogans: stringList(plan.slogans),
          keyMessages: stringList(plan.keyMessages),
          proposedTasks: parseProposedTasks(plan.proposedTasks),
        }
      : null;
  };
  return { proposal: read("PROPOSED"), approved: read("APPROVED") };
};

/** Tworzy propozycję planu. Niczego nie zmienia w zadaniach, dopóki człowiek jej nie zatwierdzi. */
export async function proposePlan(eventId: string, memberId: string, onStep?: (text: string) => void) {
  const event = await getEventOrThrow(eventId);
  const window = planningWindow(event.startsAt, new Date());
  if (!window) throw new UserFacingError("To wydarzenie już się odbyło, więc nie ma czego planować.");
  const [{ activeModel: model }, lessons] = await Promise.all([getSettings(), getLessons(eventId)]);

  const { result } = await trackGeneration({ kind: "PLAN", model, eventId, memberId }, () =>
    generatePlan({ llm: getLlm(), model, event, channels: parseChannels(event.channels), window, lessons, onStep }),
  );

  return db.$transaction(async (tx) => {
    await tx.campaignPlan.updateMany({ where: { eventId, status: "PROPOSED" }, data: { status: "REPLACED" } });
    return tx.campaignPlan.create({
      data: {
        eventId,
        model,
        slogans: result.slogans,
        keyMessages: result.keyMessages,
        proposedTasks: result.tasks,
      },
    });
  });
}

/**
 * Zatwierdza propozycję i dopiero teraz tworzy zadania.
 * Nierozpoczęte zadania z poprzedniego planu znikają; rozpoczęte, gotowe i dodane ręcznie zostają.
 */
export async function approvePlan(input: PlanApproval, memberId: string) {
  const plan = await db.campaignPlan.findUnique({ where: { id: input.planId }, include: { event: true } });
  if (!plan || plan.status !== "PROPOSED") throw new UserFacingError("Ta propozycja jest już nieaktualna. Odśwież stronę.");

  const accepted = new Map(input.tasks.map((task) => [task.id, task.assigneeId]));
  const tasks = parseProposedTasks(plan.proposedTasks).filter((task) => accepted.has(task.id));
  if (!tasks.length) throw new UserFacingError("Zostaw w planie co najmniej jedno działanie.");
  await assertActiveMembers([...accepted.values()]);

  await db.$transaction(async (tx) => {
    await tx.task.deleteMany({ where: { eventId: plan.eventId, planId: { not: null }, status: "TODO" } });
    await tx.campaignPlan.updateMany({ where: { eventId: plan.eventId, status: "APPROVED" }, data: { status: "REPLACED" } });
    await tx.campaignPlan.update({
      where: { id: plan.id },
      data: { status: "APPROVED", chosenSlogan: input.chosenSlogan, approvedById: memberId, approvedAt: new Date() },
    });
    await tx.task.createMany({
      data: tasks.map((task) => ({
        eventId: plan.eventId,
        planId: plan.id,
        channel: task.channel,
        title: task.title,
        description: task.description,
        dueAt: offsetToDueDate(plan.event.startsAt, task.offset),
        assigneeId: accepted.get(task.id) ?? null,
      })),
    });
  });
  await logActivity(`Zatwierdzono plan kampanii (${plural(tasks.length, "zadanie", "zadania", "zadań")})`, memberId, plan.eventId);
  return plan.eventId;
}

export async function rejectPlan(planId: string, memberId: string) {
  const plan = await db.campaignPlan.findUnique({ where: { id: planId } });
  if (!plan || plan.status !== "PROPOSED") throw new UserFacingError("Ta propozycja jest już nieaktualna. Odśwież stronę.");
  await db.campaignPlan.update({ where: { id: planId }, data: { status: "REJECTED" } });
  await logActivity("Odrzucono propozycję planu", memberId, plan.eventId);
  return plan.eventId;
}

/** Zadania można przypisać tylko aktywnym członkom zespołu. */
export async function assertActiveMembers(ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!unique.length) return;
  const found = await db.member.count({ where: { id: { in: unique }, active: true } });
  if (found !== unique.length) throw new UserFacingError("Wybrana osoba nie jest już w zespole. Odśwież stronę.");
}
