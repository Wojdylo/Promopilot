import { modelLabel } from "@/agent/models";
import { getSettings } from "@/domain/settings";
import { errorResponse } from "@/lib/job-stream";
import { getModelStatus } from "@/lib/model-status";
import { requireMember } from "@/lib/session";

/** Skrócony status modelu do nagłówka. Szczegóły sprzętu widać tylko w Ustawieniach. */
export async function GET() {
  try {
    await requireMember();
    const [status, settings] = await Promise.all([getModelStatus(), getSettings()]);
    const active = status.models.find((model) => model.id === settings.activeModel);
    return Response.json(
      { ready: status.connected && Boolean(active?.installed), connected: status.connected, label: modelLabel(settings.activeModel) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
