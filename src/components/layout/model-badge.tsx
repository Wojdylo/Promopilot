"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface Status {
  ready: boolean;
  connected: boolean;
  label: string;
}

const REFRESH_MS = 30_000;

/** Status modelu w nagłówku. Odświeża się sam, żeby od razu było widać awarię Ollamy. */
export function ModelBadge() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const response = await fetch("/api/model", { cache: "no-store" }).catch(() => null);
      const data = response?.ok ? ((await response.json()) as Status) : null;
      if (active) setStatus(data ?? { ready: false, connected: false, label: "Model AI" });
    };
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const text = !status ? "sprawdzam…" : status.ready ? "połączony" : status.connected ? "niepobrany" : "niedostępny";
  return (
    <Link
      href="/ustawienia"
      className="flex h-10 min-w-0 items-center gap-2 rounded-full bg-card px-3 text-xs shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60 sm:text-sm"
    >
      <span
        aria-hidden
        className={cn("size-2.5 shrink-0 rounded-full", !status ? "bg-muted-foreground" : status.ready ? "bg-success" : "bg-destructive")}
      />
      <span role="status" className="truncate">
        <span className="sr-only">Model AI: </span>
        {status && <span className={cn("font-medium", !status.ready && "hidden sm:inline")}>{status.label}<span className="hidden sm:inline">, </span></span>}
        {/* Na telefonie mieści się nazwa modelu albo opis problemu. */}
        <span className={cn(status?.ready && "sr-only sm:not-sr-only")}>{text}</span>
      </span>
    </Link>
  );
}
