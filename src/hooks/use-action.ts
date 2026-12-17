"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

const OFFLINE = "Brak połączenia z aplikacją. Sprawdź internet i czy komputer z aplikacją jest włączony.";

/** Wywołuje akcję serwerową i pokazuje wynik jako powiadomienie. */
export function useAction() {
  const [pending, startTransition] = useTransition();

  const run = <T>(action: () => Promise<ActionResult<T>>, success?: string, onSuccess?: (data: T) => void) =>
    startTransition(async () => {
      const result = await action().catch((): ActionResult<T> => ({ ok: false, error: OFFLINE }));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (success) toast.success(success);
      onSuccess?.(result.data);
    });

  return { pending, run };
}
