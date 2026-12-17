"use server";

import { z } from "zod";
import { approveReport, reopenReport, saveReport } from "@/domain/reports";
import { reportSchema, reportTextSchema, type ReportInput, type ReportText } from "@/domain/schemas";
import { runAction } from "@/lib/action";

const eventId = z.string().min(1);

export async function saveReportAction(id: string, input: ReportInput) {
  return runAction(
    { id, input },
    { schema: z.object({ id: eventId, input: reportSchema }), run: (data, member) => saveReport(data.id, data.input, member.id) },
  );
}

export async function approveReportAction(id: string, input: ReportText) {
  return runAction(
    { id, input },
    { schema: z.object({ id: eventId, input: reportTextSchema }), run: (data, member) => approveReport(data.id, data.input, member.id) },
  );
}

export async function reopenReportAction(id: string) {
  return runAction(id, { schema: eventId, run: (data, member) => reopenReport(data, member.id) });
}
