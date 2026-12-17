import type { NextRequest } from "next/server";
import { z } from "zod";
import { UserFacingError } from "@/agent/errors";
import { getChat, sendChat } from "@/domain/chat";
import { getEventOrThrow } from "@/domain/events";
import { errorResponse, streamJob } from "@/lib/job-stream";
import { requireMember } from "@/lib/session";

const bodySchema = z.object({ eventId: z.string().nullable(), text: z.string().trim().min(1).max(1500) });

export async function GET(request: NextRequest) {
  try {
    const member = await requireMember();
    return Response.json(await getChat(member.id, request.nextUrl.searchParams.get("wydarzenie")), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const member = await requireMember();
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) throw new UserFacingError("Wpisz wiadomość, najwyżej 1500 znaków.");
    const { eventId, text } = body.data;
    if (eventId) await getEventOrThrow(eventId);
    return streamJob({
      key: `chat:${member.id}`,
      eventId: eventId ?? "",
      memberId: member.id,
      work: (send) =>
        sendChat({
          memberId: member.id,
          eventId,
          text,
          onStatus: (status) => send({ type: "status", text: status }),
          onText: (content) => send({ type: "partial", content }),
        }),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
