import type { NextRequest } from "next/server";
import { buildIcs } from "@/domain/ics";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/job-stream";
import { requireMember } from "@/lib/session";

/** Plik .ics do wczytania w Google Calendar: cały harmonogram albo tylko moje zadania. */
export async function GET(request: NextRequest) {
  try {
    const member = await requireMember();
    const mine = request.nextUrl.searchParams.get("moje") === "1";
    const [events, tasks] = await Promise.all([
      db.event.findMany({ orderBy: { startsAt: "asc" } }),
      db.task.findMany({
        where: { assigneeId: mine ? member.id : undefined },
        orderBy: { dueAt: "asc" },
        include: { event: { select: { name: true } }, assignee: { select: { name: true } } },
      }),
    ]);
    return new Response(buildIcs(events, tasks, new Date()), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${mine ? "moje-zadania" : "harmonogram"}.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
