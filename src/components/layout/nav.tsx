"use client";

import { CalendarRange, LayoutDashboard, PartyPopper, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Pulpit", icon: LayoutDashboard },
  { href: "/wydarzenia", label: "Wydarzenia", icon: PartyPopper },
  { href: "/wydarzenia/nowe", label: "Nowe", icon: Plus },
  { href: "/harmonogram", label: "Harmonogram", icon: CalendarRange },
  { href: "/ustawienia", label: "Ustawienia", icon: Settings },
];

function useActiveHref() {
  const pathname = usePathname();
  // Najdłuższe dopasowanie, żeby „Nowe” nie podświetlało też „Wydarzeń”.
  return LINKS.filter(({ href }) => (href === "/" ? pathname === "/" : pathname.startsWith(href))).at(-1)?.href;
}

export function DesktopNav() {
  const active = useActiveHref();
  return (
    <nav aria-label="Główna nawigacja" className="hidden items-center gap-1 rounded-full bg-card p-1 shadow-sm lg:flex">
      {LINKS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active === href ? "page" : undefined}
          className={cn(
            "flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
            active === href ? "bg-primary text-primary-foreground" : "text-link hover:bg-accent",
          )}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function MobileNav() {
  const active = useActiveHref();
  return (
    <nav
      aria-label="Główna nawigacja"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {LINKS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active === href ? "page" : undefined}
          className={cn(
            "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset",
            active === href ? "text-link" : "text-muted-foreground",
          )}
        >
          <span className={cn("rounded-full px-3 py-1", active === href && "bg-brand-soft")}>
            <Icon aria-hidden className="size-5" />
          </span>
          {label}
        </Link>
      ))}
    </nav>
  );
}
