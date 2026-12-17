"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { deleteEventAction } from "@/app/actions/events";
import { ConfirmButton } from "@/components/common/confirm-button";
import { useAction } from "@/hooks/use-action";

export function DeleteEventButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <ConfirmButton
      variant="destructive"
      disabled={pending}
      title="Usunąć wydarzenie?"
      description={`„${name}” zniknie razem z planem, zadaniami i postami. Tego nie da się cofnąć.`}
      confirmLabel="Usuń wydarzenie"
      onConfirm={() => run(() => deleteEventAction(id), "Usunięto wydarzenie", () => router.push("/wydarzenia"))}
    >
      <Trash2 aria-hidden /> Usuń
    </ConfirmButton>
  );
}
