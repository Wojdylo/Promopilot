"use client";

import { Check, X } from "lucide-react";
import { approveProposalAction, rejectProposalAction } from "@/app/actions/agent";
import { Button } from "@/components/ui/button";
import type { ProposalView } from "@/domain/proposals";
import { useAction } from "@/hooks/use-action";

const DECIDED: Record<string, string> = { APPROVED: "Zatwierdzona", REJECTED: "Odrzucona" };

/** Podgląd zmiany zaproponowanej przez agenta. Bez kliknięcia „Zatwierdź” nic się nie zmienia. */
export function ProposalCard({ proposal, onDecided }: { proposal: ProposalView; onDecided?: () => void }) {
  const { pending, run } = useAction();
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 text-sm">
      <p className="font-semibold">{proposal.title}</p>
      <ul className="space-y-1 text-muted-foreground">
        {proposal.preview.map((line) => <li key={line}>{line}</li>)}
      </ul>
      {proposal.status === "PENDING" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={pending} onClick={() => run(() => approveProposalAction(proposal.id), "Zmiana zapisana", onDecided)}>
            <Check aria-hidden /> Zatwierdź
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => rejectProposalAction(proposal.id), "Propozycja odrzucona", onDecided)}>
            <X aria-hidden /> Anuluj
          </Button>
        </div>
      ) : (
        <p className="font-medium">{DECIDED[proposal.status]}</p>
      )}
    </div>
  );
}
