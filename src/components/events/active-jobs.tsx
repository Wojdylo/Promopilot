"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Notice } from "@/components/common/ui-blocks";

const REFRESH_MS = 4000;

/** Gdy ktoś inny (albo inna karta) generuje treść, strona sama się odświeża, aż wynik będzie gotowy. */
export function ActiveJobs({ count }: { count: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!count) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [count, router]);

  if (!count) return null;
  return <div role="status" className="mb-4"><Notice>Model pracuje teraz nad treścią dla tego wydarzenia. Wynik pojawi się tu sam.</Notice></div>;
}
