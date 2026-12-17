import { getEventOrThrow } from "@/domain/events";
import { proposePlan } from "@/domain/plans";
import { errorResponse, streamJob } from "@/lib/job-stream";
import { requireMember } from "@/lib/session";

export async function POST(_request: Request, { params }: RouteContext<"/api/events/[id]/plan">) {
  try {
    const member = await requireMember();
    const { id } = await params;
    await getEventOrThrow(id);
    return streamJob({
      key: `plan:${id}`,
      eventId: id,
      memberId: member.id,
      work: (send) => proposePlan(id, member.id, (text) => send({ type: "status", text })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
