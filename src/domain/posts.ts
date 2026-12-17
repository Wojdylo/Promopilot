import { UserFacingError } from "@/agent/errors";
import { getLlm } from "@/agent/llm";
import { generatePost, type RewriteAction } from "@/agent/posts";
import { db } from "@/lib/db";
import { logActivity } from "./activity";
import { CHANNELS, isChannelId, type ChannelId } from "./channels";
import { getEventOrThrow } from "./events";
import { findPlaceholders } from "./fact-check";
import { trackGeneration } from "./generations";
import { getPlans } from "./plans";
import { getSettings } from "./settings";

export const MAX_POST_LENGTH = 6000;

interface GenerateInput {
  eventId: string;
  memberId: string;
  onPartial?: (content: string) => void;
}

async function loadPost(postId: string) {
  const post = await db.post.findUnique({
    where: { id: postId },
    include: { versions: { orderBy: { number: "desc" } } },
  });
  if (!post || !post.versions.length) throw new UserFacingError("Nie znaleziono posta. Odśwież stronę.");
  return { ...post, current: post.versions[0] };
}

/** Wszystko, co model powinien wiedzieć poza samym wydarzeniem: ton, wzory i zatwierdzony plan. */
async function writingContext(eventId: string) {
  const [event, settings, samples, plans] = await Promise.all([
    getEventOrThrow(eventId),
    getSettings(),
    db.voiceSample.findMany({ orderBy: { createdAt: "desc" }, take: 3 }),
    getPlans(eventId),
  ]);
  return {
    model: settings.activeModel,
    options: {
      llm: getLlm(),
      model: settings.activeModel,
      event,
      tone: settings.toneDescription,
      samples: samples.map((sample) => sample.content),
      slogan: plans.approved?.chosenSlogan,
      keyMessages: plans.approved?.keyMessages,
    },
  };
}

export async function createPostDraft({ eventId, memberId, onPartial }: GenerateInput, channel: ChannelId) {
  const { model, options } = await writingContext(eventId);
  const { result, durationMs } = await trackGeneration({ kind: "POST", model, eventId, memberId }, () =>
    generatePost({ ...options, channel, action: "CREATE", onPartial }),
  );
  return db.post.create({
    data: {
      eventId,
      channel,
      versions: {
        create: { number: 1, content: result.content, author: "AI", action: "CREATE", model, durationMs, createdById: memberId },
      },
    },
  });
}

export async function rewritePost(
  postId: string,
  action: RewriteAction,
  memberId: string,
  onPartial?: (content: string) => void,
) {
  const post = await loadPost(postId);
  assertDraft(post.status);
  if (!isChannelId(post.channel)) throw new UserFacingError("Ten post ma nieznany kanał.");
  const channel = post.channel;
  const { model, options } = await writingContext(post.eventId);
  const { result, durationMs } = await trackGeneration({ kind: "POST", model, eventId: post.eventId, memberId }, () =>
    generatePost({ ...options, channel, action, current: post.current.content, onPartial }),
  );
  await addVersion(post.id, { content: result.content, author: "AI", action, model, durationMs, createdById: memberId });
}

export async function editPost(postId: string, content: string, memberId: string) {
  const text = content.trim();
  if (!text) throw new UserFacingError("Treść nie może być pusta.");
  if (text.length > MAX_POST_LENGTH) throw new UserFacingError(`Treść może mieć najwyżej ${MAX_POST_LENGTH} znaków.`);
  const post = await loadPost(postId);
  assertDraft(post.status);
  if (text === post.current.content.trim()) return post.eventId;
  await addVersion(post.id, { content: text, author: "HUMAN", action: "EDIT", createdById: memberId });
  return post.eventId;
}

/** `versionId` chroni przed zatwierdzeniem treści, którą ktoś w międzyczasie zmienił. */
export async function approvePost(postId: string, versionId: string, memberId: string) {
  const post = await loadPost(postId);
  assertDraft(post.status);
  if (post.current.id !== versionId) {
    throw new UserFacingError("Ktoś właśnie zmienił tę treść. Odśwież stronę i przeczytaj nową wersję.");
  }
  if (findPlaceholders(post.current.content).length) {
    throw new UserFacingError("Uzupełnij miejsca oznaczone [UZUPEŁNIJ], zanim zatwierdzisz post.");
  }
  await db.post.update({
    where: { id: postId },
    data: {
      status: "APPROVED",
      approvedById: memberId,
      approvedAt: new Date(),
      approvedUnchanged: post.versions.every((version) => version.author === "AI"),
    },
  });
  const material = isChannelId(post.channel) ? CHANNELS[post.channel].material : "Post";
  await logActivity(`Zatwierdzono: ${material}`, memberId, post.eventId);
  return post.eventId;
}

/** Cofa zatwierdzenie, żeby można było jeszcze coś poprawić. */
export async function reopenPost(postId: string, memberId: string) {
  const post = await loadPost(postId);
  await db.post.update({
    where: { id: postId },
    data: { status: "DRAFT", approvedById: null, approvedAt: null, approvedUnchanged: null },
  });
  await logActivity("Cofnięto zatwierdzenie posta", memberId, post.eventId);
  return post.eventId;
}

export async function deletePost(postId: string, memberId: string) {
  const post = await loadPost(postId);
  assertDraft(post.status);
  await db.post.delete({ where: { id: postId } });
  await logActivity("Usunięto szkic posta", memberId, post.eventId);
  return post.eventId;
}

function assertDraft(status: string) {
  if (status !== "DRAFT") throw new UserFacingError("Ten post jest już zatwierdzony. Najpierw cofnij zatwierdzenie.");
}

type NewVersion = {
  content: string;
  author: "AI" | "HUMAN";
  action: string;
  model?: string;
  durationMs?: number;
  createdById: string;
};

/** Numer wersji liczymy w transakcji, żeby dwie równoczesne zmiany się nie nadpisały. */
const addVersion = (postId: string, version: NewVersion) =>
  db.$transaction(async (tx) => {
    const last = await tx.postVersion.findFirst({ where: { postId }, orderBy: { number: "desc" } });
    const post = await tx.post.findUnique({ where: { id: postId } });
    if (!post) throw new UserFacingError("Ten post został w międzyczasie usunięty.");
    assertDraft(post.status);
    await tx.postVersion.create({ data: { ...version, postId, number: (last?.number ?? 0) + 1 } });
  });
