"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { setModelAction } from "@/app/actions/settings";
import { Notice, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { MemoryFit, ModelStatus } from "@/lib/model-status";

const FIT_LABELS: Record<MemoryFit, string> = {
  loaded: "Jest już wczytany i gotowy do pracy.",
  gpu: "Zmieści się na karcie graficznej.",
  mixed: "Częściowo trafi do pamięci RAM, więc będzie pisał wolniej.",
  low: "Za mało wolnej pamięci.",
};

const gb = (value: number) => `${value.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} GB`;
const code = "block w-fit max-w-full overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-sm text-foreground";

interface ModelSettingsProps {
  status: ModelStatus;
  activeId: string;
  fallbackId: string;
  isAdmin: boolean;
}

export function ModelSettings({ status, activeId, fallbackId, isAdmin }: ModelSettingsProps) {
  const router = useRouter();
  const { pending, run } = useAction();
  const { memory, models } = status;
  const active = models.find((model) => model.id === activeId);
  const fallback = models.find((model) => model.id === fallbackId);
  const select = (id: string) => run(() => setModelAction(id), "Zmieniono model");

  return (
    <Section
      title="Model AI"
      action={<Button variant="outline" size="sm" onClick={() => router.refresh()}><RefreshCw aria-hidden /> Sprawdź ponownie</Button>}
    >
      <div className="space-y-5">
        {!status.connected && (
          <Notice tone="warning" title="Ollama nie działa">
            <p>Bez niej agent niczego nie napisze. Reszta aplikacji działa normalnie. Na komputerze z aplikacją:</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Otwórz menu Start i uruchom program Ollama. Jego ikona pojawi się obok zegara.</li>
              <li>Jeśli go nie ma, zainstaluj go ze strony ollama.com/download.</li>
              <li>Odczekaj chwilę i kliknij „Sprawdź ponownie”.</li>
            </ol>
          </Notice>
        )}

        {status.connected && active && !active.installed && (
          <Notice tone="warning" title={`${active.label} nie jest pobrany`}>
            <p className="mb-2">Na komputerze z aplikacją otwórz PowerShell i wpisz:</p>
            <code className={code}>ollama pull {active.id}</code>
          </Notice>
        )}

        {active?.fit === "low" && (
          <Notice tone="warning" title="Za mało wolnej pamięci na wybrany model">
            <p>{active.label} potrzebuje około {gb(active.sizeGb + 1.2)}. Zamknij przeglądarkę lub inne duże programy{activeId !== fallbackId ? " albo wybierz mniejszy model" : ""}.</p>
            {isAdmin && fallback && activeId !== fallbackId && (
              <Button size="sm" className="mt-2" disabled={pending} onClick={() => select(fallbackId)}>Przełącz na {fallback.label}</Button>
            )}
          </Notice>
        )}

        <dl className="grid gap-3 sm:grid-cols-2">
          <Memory label="Wolna pamięć RAM" free={memory.ramFreeGb} total={memory.ramTotalGb} />
          {memory.gpuFreeGb !== null && memory.gpuTotalGb !== null && (
            <Memory label="Wolna pamięć karty graficznej" free={memory.gpuFreeGb} total={memory.gpuTotalGb} />
          )}
        </dl>

        <fieldset disabled={!isAdmin || pending}>
          <legend className="mb-3 font-semibold">Aktywny model</legend>
          <div className="space-y-2">
            {models.map((model) => (
              <label key={model.id} className="flex cursor-pointer gap-3 rounded-xl border p-4 has-checked:border-primary has-checked:bg-brand-soft has-disabled:cursor-default">
                <input type="radio" name="model" className="mt-1 size-4 shrink-0 accent-primary" checked={model.id === activeId} onChange={() => select(model.id)} />
                <span className="min-w-0">
                  <span className="font-medium">{model.label}</span>
                  <span className="block text-sm text-muted-foreground">
                    {model.description} Rozmiar {gb(model.sizeGb)}. {status.connected && !model.installed ? "Niepobrany." : FIT_LABELS[model.fit]}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {!isAdmin && <p className="mt-3 text-sm text-muted-foreground">Model zmienia administrator.</p>}
        </fieldset>
      </div>
    </Section>
  );
}

const Memory = ({ label, free, total }: { label: string; free: number; total: number }) => (
  <div className="rounded-xl bg-muted p-4">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="text-xl font-semibold">{gb(free)} <span className="text-sm font-normal text-muted-foreground">z {gb(total)}</span></dd>
  </div>
);
