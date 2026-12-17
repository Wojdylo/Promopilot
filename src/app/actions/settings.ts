"use server";

import { z } from "zod";
import { saveMember, setMemberActive } from "@/domain/members";
import { memberSchema, type MemberInput } from "@/domain/schemas";
import { getSettings, setActiveModel } from "@/domain/settings";
import { runAction } from "@/lib/action";
import { db } from "@/lib/db";

export async function setModelAction(modelId: string) {
  return runAction(modelId, { schema: z.string(), adminOnly: true, run: (data) => setActiveModel(data) });
}

export async function saveToneAction(tone: string) {
  return runAction(tone, {
    schema: z.string().trim().max(600, "Opis tonu może mieć najwyżej 600 znaków."),
    adminOnly: true,
    run: async (toneDescription) => {
      await getSettings();
      await db.settings.update({ where: { id: 1 }, data: { toneDescription } });
    },
  });
}

export async function addSampleAction(content: string) {
  return runAction(content, {
    schema: z.string().trim().min(30, "Wklej cały post, co najmniej 30 znaków.").max(3000, "Post może mieć najwyżej 3000 znaków."),
    adminOnly: true,
    run: async (data) => {
      await db.voiceSample.create({ data: { content: data } });
    },
  });
}

export async function deleteSampleAction(id: string) {
  return runAction(id, {
    schema: z.string(),
    adminOnly: true,
    run: async (data) => {
      await db.voiceSample.deleteMany({ where: { id: data } });
    },
  });
}

export async function saveMemberAction(id: string | null, input: MemberInput) {
  return runAction(
    { id, input },
    {
      schema: z.object({ id: z.string().nullable(), input: memberSchema }),
      adminOnly: true,
      run: async (data) => {
        await saveMember(data.id, data.input);
      },
    },
  );
}

export async function setMemberActiveAction(id: string, active: boolean) {
  return runAction(
    { id, active },
    {
      schema: z.object({ id: z.string(), active: z.boolean() }),
      adminOnly: true,
      run: (data) => setMemberActive(data.id, data.active),
    },
  );
}

export async function finishOnboardingAction() {
  return runAction(null, {
    schema: z.null(),
    run: async (_data, member) => {
      await db.member.update({ where: { id: member.id }, data: { onboardedAt: new Date() } });
    },
  });
}
