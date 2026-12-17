import { getEventOrThrow } from "@/domain/events";
import { writeReport } from "@/domain/reports";
import { errorResponse, streamJob } from "@/lib/job-stream";
import { requireMember } from "@/lib/session";

/** Pisze podsumowanie i wnioski na podstawie zapisanych wyników. */
export async function POST(_request: Request, { params }: RouteContext<"/api/events/[id]/report">) {
  try {
    const member = await requireMember();
    const { id } = await params;
    await getEventOrThrow(id);
    return streamJob({
      key: `report:${id}`,
      eventId: id,
      memberId: member.id,
      work: (send) => {
        send({ type: "status", text: "Porównuję wyniki z celem i piszę wnioski…" });
        return writeReport(id, member.id);
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
