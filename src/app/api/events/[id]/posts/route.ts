import { z } from "zod";
import { UserFacingError } from "@/agent/errors";
import { CHANNELS, CHANNEL_IDS } from "@/domain/channels";
import { getEventOrThrow } from "@/domain/events";
import { createPostDraft } from "@/domain/posts";
import { errorResponse, streamJob } from "@/lib/job-stream";
import { requireMember } from "@/lib/session";

const bodySchema = z.object({ channel: z.enum(CHANNEL_IDS) });

export async function POST(request: Request, { params }: RouteContext<"/api/events/[id]/posts">) {
  try {
    const member = await requireMember();
    const { id } = await params;
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) throw new UserFacingError("Wybierz kanał, dla którego mam przygotować treść.");
    await getEventOrThrow(id);
    const { channel } = body.data;
    return streamJob({
      key: `post:${id}:${channel}`,
      eventId: id,
      memberId: member.id,
      work: (send) => {
        send({ type: "status", text: `Tworzę: ${CHANNELS[channel].material}…` });
        return createPostDraft(
          { eventId: id, memberId: member.id, onPartial: (content) => send({ type: "partial", content }) },
          channel,
        );
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
