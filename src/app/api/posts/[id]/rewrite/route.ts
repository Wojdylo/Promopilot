import { z } from "zod";
import { UserFacingError } from "@/agent/errors";
import { REWRITE_ACTIONS } from "@/agent/posts";
import { rewritePost } from "@/domain/posts";
import { db } from "@/lib/db";
import { errorResponse, streamJob } from "@/lib/job-stream";
import { requireMember } from "@/lib/session";

const bodySchema = z.object({ action: z.enum(REWRITE_ACTIONS) });

export async function POST(request: Request, { params }: RouteContext<"/api/posts/[id]/rewrite">) {
  try {
    const member = await requireMember();
    const { id } = await params;
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) throw new UserFacingError("Nie wiem, co zmienić w tym poście.");
    const post = await db.post.findUnique({ where: { id }, select: { eventId: true } });
    if (!post) throw new UserFacingError("Nie znaleziono posta. Odśwież stronę.");
    return streamJob({
      key: `rewrite:${id}`,
      eventId: post.eventId,
      memberId: member.id,
      work: (send) => {
        send({ type: "status", text: "Przerabiam treść…" });
        return rewritePost(id, body.data.action, member.id, (content) => send({ type: "partial", content }));
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
