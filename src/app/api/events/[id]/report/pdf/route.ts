import { UserFacingError } from "@/agent/errors";
import { getReport } from "@/domain/reports";
import { errorResponse } from "@/lib/job-stream";
import { renderReportPdf } from "@/lib/report-pdf";
import { requireMember } from "@/lib/session";

export async function GET(_request: Request, { params }: RouteContext<"/api/events/[id]/report/pdf">) {
  try {
    await requireMember();
    const { id } = await params;
    const report = await getReport(id);
    if (!report?.summary) throw new UserFacingError("Ten raport nie jest jeszcze gotowy.");
    const pdf = await renderReportPdf(report);
    const name = encodeURIComponent(`Raport - ${report.event.name}.pdf`);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="raport.pdf"; filename*=UTF-8''${name}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
