"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { addSampleAction, deleteSampleAction, saveToneAction } from "@/app/actions/settings";
import { ConfirmButton } from "@/components/common/confirm-button";
import { Field, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";

/** Ton głosu: krótki opis i dawne posty, które model naśladuje. */
export function VoiceSettings({ tone, samples }: { tone: string; samples: { id: string; content: string }[] }) {
  const { pending, run } = useAction();
  const [text, setText] = useState(tone);
  const [sample, setSample] = useState("");
  return (
    <Section title="Ton głosu">
      <div className="space-y-6">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => saveToneAction(text), "Zapisano ton głosu");
          }}
        >
          <Field id="tone" label="Opis stylu" hint="Na przykład: luźno, na „Ty”, z humorem, bez korporacyjnych zwrotów.">
            <Textarea id="tone" value={text} maxLength={600} aria-describedby="tone-hint" onChange={(event) => setText(event.target.value)} />
          </Field>
          <Button type="submit" disabled={pending || text.trim() === tone}>Zapisz opis</Button>
        </form>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => addSampleAction(sample), "Dodano przykład", () => setSample(""));
          }}
        >
          <Field id="sample" label="Dodaj dawny post jako wzór" hint="Model korzysta z 3 najnowszych przykładów. Wklej posty, które dobrze się przyjęły.">
            <Textarea id="sample" value={sample} maxLength={3000} aria-describedby="sample-hint" onChange={(event) => setSample(event.target.value)} />
          </Field>
          <Button type="submit" variant="outline" disabled={pending || !sample.trim()}>Dodaj przykład</Button>
        </form>

        {samples.length > 0 && (
          <div>
            <h3 className="mb-2 font-semibold">Przykłady ({samples.length})</h3>
            <ul className="space-y-2">
              {samples.map(({ id, content }) => (
                <li key={id} className="flex items-start gap-2 rounded-xl border p-4 text-sm">
                  <p className="line-clamp-4 min-w-0 flex-1 break-words whitespace-pre-wrap">{content}</p>
                  <ConfirmButton
                    variant="ghost" size="icon" disabled={pending} aria-label="Usuń przykład"
                    title="Usunąć przykład?" description="Model przestanie się na nim wzorować." confirmLabel="Usuń"
                    onConfirm={() => run(() => deleteSampleAction(id), "Usunięto przykład")}
                  >
                    <Trash2 aria-hidden />
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
