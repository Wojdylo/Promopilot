import { db } from "@/lib/db";

/** Zapisuje wpis do „Ostatnich aktywności”. */
export const logActivity = (summary: string, memberId: string, eventId?: string) =>
  db.activityLog.create({ data: { summary, memberId, eventId } });
