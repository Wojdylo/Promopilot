import type { Metadata } from "next";
import { FALLBACK_MODEL } from "@/agent/models";
import { PageHeader } from "@/components/common/ui-blocks";
import { MemberSettings } from "@/components/settings/member-settings";
import { ModelSettings } from "@/components/settings/model-settings";
import { VoiceSettings } from "@/components/settings/voice-settings";
import { getSettings } from "@/domain/settings";
import { db } from "@/lib/db";
import { getModelStatus } from "@/lib/model-status";
import { requirePageMember } from "@/lib/session";

export const metadata: Metadata = { title: "Ustawienia" };

export default async function SettingsPage() {
  const member = await requirePageMember();
  const isAdmin = member.role === "ADMIN";
  const [settings, status] = await Promise.all([getSettings(), getModelStatus()]);
  return (
    <>
      <PageHeader title="Ustawienia" />
      <div className="max-w-3xl space-y-6">
        <ModelSettings status={status} activeId={settings.activeModel} fallbackId={FALLBACK_MODEL} isAdmin={isAdmin} />
        {isAdmin && <AdminSettings tone={settings.toneDescription} />}
      </div>
    </>
  );
}

async function AdminSettings({ tone }: { tone: string }) {
  const [samples, members] = await Promise.all([
    db.voiceSample.findMany({ orderBy: { createdAt: "desc" } }),
    db.member.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
  ]);
  return (
    <>
      <VoiceSettings tone={tone} samples={samples.map(({ id, content }) => ({ id, content }))} />
      <MemberSettings
        members={members.map(({ id, name, email, role, jobTitle, active, isDemo }) => ({
          id, name, email, role: role === "ADMIN" ? "ADMIN" : "MEMBER", jobTitle: jobTitle ?? "", active, isDemo,
        }))}
      />
    </>
  );
}
