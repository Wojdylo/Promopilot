import Image from "next/image";
import Link from "next/link";
import { ChatPanel } from "@/components/agent/chat-panel";
import { ModelBadge } from "@/components/layout/model-badge";
import { DesktopNav, MobileNav } from "@/components/layout/nav";
import { UserMenu } from "@/components/layout/user-menu";
import { Onboarding } from "@/components/onboarding";
import { requirePageMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const member = await requirePageMember();
  return (
    <>
      <a
        href="#tresc"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Przejdź do treści
      </a>
      <header className="sticky top-0 z-30 bg-brand">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-card py-1 pr-4 pl-1 font-semibold text-link shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            {/* Podmień plik public/logo.svg na logo swojej organizacji. */}
            <Image src="/logo.svg" alt="" width={32} height={32} unoptimized priority className="size-8 rounded-full object-contain" />
            PromoPilot
          </Link>
          <DesktopNav />
          <div className="flex min-w-0 items-center gap-2">
            <ModelBadge />
            <UserMenu name={member.name} isAdmin={member.role === "ADMIN"} />
          </div>
        </div>
      </header>
      <main id="tresc" className="mx-auto max-w-6xl px-4 pt-6 pb-40 lg:pb-28">
        {children}
      </main>
      <ChatPanel />
      <MobileNav />
      {!member.onboardedAt && <Onboarding />}
    </>
  );
}
