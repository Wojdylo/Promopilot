import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays } from "date-fns";
import { authorizeTestAccount, findAllowedMember, isDevLoginEnabled } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDateInput, daysBetween } from "@/domain/dates";
import { createEvent, updateEvent } from "@/domain/events";
import { saveMember, setMemberActive } from "@/domain/members";
import { approvePlan, getPlans, parseProposedTasks, proposePlan } from "@/domain/plans";
import { approvePost, createPostDraft, editPost, reopenPost, rewritePost } from "@/domain/posts";
import type { EventInput } from "@/domain/schemas";
import { setTaskStatus } from "@/domain/tasks";

let adminId = "";
let eventId = "";
const input = (days: number): EventInput => ({
  name: "Koncert", date: toDateInput(addDays(new Date(), days)), time: "19:00", location: "Klub",
  audience: "studenci", goal: "frekwencja", targetAttendance: 200, channels: ["instagram", "email"], notes: "",
});

beforeAll(async () => {
  adminId = (await db.member.create({ data: { email: "admin@example.com", name: "Admin", role: "ADMIN" } })).id;
});
beforeEach(async () => {
  eventId = (await createEvent(input(30), adminId)).id;
});

const latest = (postId: string) => db.postVersion.findFirstOrThrow({ where: { postId }, orderBy: { number: "desc" } });

async function approveWholePlan() {
  const plan = await proposePlan(eventId, adminId);
  const tasks = parseProposedTasks(plan.proposedTasks).map((task) => ({ id: task.id, assigneeId: null }));
  await approvePlan({ planId: plan.id, chosenSlogan: "Hasło", tasks }, adminId);
  return tasks.length;
}

describe("plan kampanii", () => {
  it("nie tworzy zadań przed zatwierdzeniem", async () => {
    await proposePlan(eventId, adminId);
    expect(await db.task.count({ where: { eventId } })).toBe(0);
    expect((await getPlans(eventId)).proposal).not.toBeNull();
  });

  it("po zatwierdzeniu tworzy tylko wybrane działania z terminem liczonym od wydarzenia", async () => {
    const plan = await proposePlan(eventId, adminId);
    const [first] = parseProposedTasks(plan.proposedTasks);
    await approvePlan({ planId: plan.id, chosenSlogan: "Hasło", tasks: [{ id: first.id, assigneeId: adminId }] }, adminId);
    const tasks = await db.task.findMany({ where: { eventId }, include: { event: true } });
    expect(tasks).toHaveLength(1);
    expect(daysBetween(tasks[0].event.startsAt, tasks[0].dueAt)).toBe(first.offset);
    expect(tasks[0].assigneeId).toBe(adminId);
  });

  it("nowy plan zostawia zadania rozpoczęte", async () => {
    const count = await approveWholePlan();
    const task = await db.task.findFirstOrThrow({ where: { eventId } });
    await setTaskStatus(task.id, "IN_PROGRESS", adminId);
    await approveWholePlan();
    expect(await db.task.count({ where: { eventId } })).toBe(count + 1);
    expect(await db.campaignPlan.count({ where: { eventId, status: "APPROVED" } })).toBe(1);
  });

  it("nie pozwala zatwierdzić tej samej propozycji dwa razy ani przypisać obcej osoby", async () => {
    const plan = await proposePlan(eventId, adminId);
    const [task] = parseProposedTasks(plan.proposedTasks);
    const approval = (assigneeId: string | null) => ({ planId: plan.id, chosenSlogan: "H", tasks: [{ id: task.id, assigneeId }] });
    await expect(approvePlan(approval("obcy"), adminId)).rejects.toThrow("nie jest już w zespole");
    await approvePlan(approval(null), adminId);
    await expect(approvePlan(approval(null), adminId)).rejects.toThrow("nieaktualna");
  });

  it("przesuwa niewykonane zadania razem z datą wydarzenia", async () => {
    await approveWholePlan();
    const [done, open] = await db.task.findMany({ where: { eventId }, take: 2, orderBy: { dueAt: "asc" } });
    await setTaskStatus(done.id, "DONE", adminId);
    expect((await updateEvent(eventId, input(37), adminId)).shiftedDays).toBe(7);
    const after = async (id: string) => (await db.task.findUniqueOrThrow({ where: { id } })).dueAt;
    expect(daysBetween(open.dueAt, await after(open.id))).toBe(7);
    expect(await after(done.id)).toEqual(done.dueAt);
  });

  it("nie planuje wydarzenia, które już było", async () => {
    await db.event.update({ where: { id: eventId }, data: { startsAt: addDays(new Date(), -2) } });
    await expect(proposePlan(eventId, adminId)).rejects.toThrow("już się odbyło");
    await expect(createEvent(input(-2), adminId)).rejects.toThrow("w przyszłości");
  });
});

describe("posty", () => {
  it("odróżnia treść modelu od poprawionej ręcznie", async () => {
    const untouched = await createPostDraft({ eventId, memberId: adminId }, "instagram");
    await rewritePost(untouched.id, "SHORTER", adminId);
    await approvePost(untouched.id, (await latest(untouched.id)).id, adminId);

    const edited = await createPostDraft({ eventId, memberId: adminId }, "instagram");
    await editPost(edited.id, "Własna treść", adminId);
    await approvePost(edited.id, (await latest(edited.id)).id, adminId);

    const flags = await db.post.findMany({ where: { id: { in: [untouched.id, edited.id] } }, orderBy: { createdAt: "asc" } });
    expect(flags.map((post) => post.approvedUnchanged)).toEqual([true, false]);
  });

  it("blokuje zatwierdzenie starej wersji i treści z luką", async () => {
    const post = await createPostDraft({ eventId, memberId: adminId }, "email");
    const old = await latest(post.id);
    await editPost(post.id, "Zagra [UZUPEŁNIJ: zespół]", adminId);
    await expect(approvePost(post.id, old.id, adminId)).rejects.toThrow("Ktoś właśnie zmienił");
    await expect(approvePost(post.id, (await latest(post.id)).id, adminId)).rejects.toThrow("UZUPEŁNIJ");
  });

  it("zatwierdzonego posta nie da się zmienić bez cofnięcia zatwierdzenia", async () => {
    const post = await createPostDraft({ eventId, memberId: adminId }, "screen");
    await approvePost(post.id, (await latest(post.id)).id, adminId);
    await expect(editPost(post.id, "x", adminId)).rejects.toThrow("zatwierdzony");
    await expect(rewritePost(post.id, "FORMAL", adminId)).rejects.toThrow("zatwierdzony");
    await reopenPost(post.id, adminId);
    await editPost(post.id, "x", adminId);
    expect((await latest(post.id)).content).toBe("x");
  });
});

describe("dostęp", () => {
  it("wpuszcza tylko aktywne osoby z listy", async () => {
    expect(await findAllowedMember("obcy@example.com")).toBeNull();
    const member = await saveMember(null, { name: "Ola", email: "ola@example.com", role: "MEMBER", jobTitle: "" });
    expect((await findAllowedMember(" OLA@example.com "))?.id).toBe(member.id);
    await setMemberActive(member.id, false);
    expect(await findAllowedMember("ola@example.com")).toBeNull();
  });

  it("nie pozwala usunąć jedynego administratora", async () => {
    await expect(setMemberActive(adminId, false)).rejects.toThrow("jedyny administrator");
    await expect(
      saveMember(adminId, { name: "Admin", email: "admin@example.com", role: "MEMBER", jobTitle: "" }),
    ).rejects.toThrow("jedyny administrator");
  });

  it("logowanie testowe przyjmuje tylko adres test@test", async () => {
    await saveMember(null, { name: "Konto testowe", email: "test@test", role: "ADMIN", jobTitle: "" });
    expect(await authorizeTestAccount("admin@example.com")).toBeNull();
    expect(await authorizeTestAccount(undefined)).toBeNull();
    expect(await authorizeTestAccount(" Test@Test ")).toMatchObject({ email: "test@test" });
  });

  it("logowanie testowe wyłącza się pod publicznym adresem", () => {
    expect(isDevLoginEnabled({ AUTH_DEV_LOGIN: "1", NEXTAUTH_URL: "http://localhost:3000" })).toBe(true);
    expect(isDevLoginEnabled({ AUTH_DEV_LOGIN: "1", NEXTAUTH_URL: "https://laptop.siec.ts.net" })).toBe(false);
    expect(isDevLoginEnabled({ AUTH_DEV_LOGIN: "0", NEXTAUTH_URL: "http://localhost:3000" })).toBe(false);
  });
});
