"use client";

import { Download, Sparkles, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { approveReportAction, reopenReportAction, saveReportAction } from "@/app/actions/reports";
import { Field, JobProgress, Notice, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, type ChannelId } from "@/domain/channels";
import { containsPersonalData } from "@/domain/privacy";
import { firstIssue, reportSchema, reportTextSchema, type ReportInput } from "@/domain/schemas";
import { useAction } from "@/hooks/use-action";
import { useJob } from "@/hooks/use-job";

interface ReportView {
  input: ReportInput;
  facts: string[];
  summary: string;
  lessons: string[];
  approved: boolean;
  modelName: string | null;
  /** Liczby z tekstu, których nie ma w wynikach. */
  unknown: string[];
  /** Zmienia się przy każdym zapisie, dzięki czemu pola pokazują świeżą treść. */
  version: string;
}

export function ReportTab({ eventId, channels, report }: { eventId: string; channels: ChannelId[]; report: ReportView | null }) {
  const router = useRouter();
  const job = useJob();
  const [editing, setEditing] = useState(!report);

  const write = async () => {
    const error = await job.run(`/api/events/${eventId}/report`);
    if (error) toast.error(error);
    else toast.success("Raport jest gotowy do sprawdzenia");
    router.refresh();
  };

  if (editing || !report) {
    return (
      <ResultsForm
        eventId={eventId}
        channels={channels}
        initial={report?.input}
        onCancel={report ? () => setEditing(false) : undefined}
        onSaved={() => {
          setEditing(false);
          void write();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Section title="Wyniki" action={<Button variant="outline" size="sm" disabled={job.running} onClick={() => setEditing(true)}>Popraw wyniki</Button>}>
        <ul className="space-y-1.5">{report.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
      </Section>

      {job.running && <JobProgress status={job.status} />}
      {!job.running && !report.summary && (
        <Section title="Raport">
          <p className="mb-4 text-muted-foreground">Wyniki są zapisane. Agent porówna je z celem i zaproponuje trzy wnioski.</p>
          <Button onClick={write}><Sparkles aria-hidden /> Napisz raport</Button>
        </Section>
      )}
      {!job.running && report.summary && <ReportText key={report.version} eventId={eventId} report={report} onRegenerate={write} />}
    </div>
  );
}

function ReportText({ eventId, report, onRegenerate }: { eventId: string; report: ReportView; onRegenerate: () => void }) {
  const { pending, run } = useAction();
  const [summary, setSummary] = useState(report.summary);
  const [lessons, setLessons] = useState(report.lessons);

  const download = (
    <Button asChild variant="outline">
      <a href={`/api/events/${eventId}/report/pdf`} download><Download aria-hidden /> Pobierz PDF</a>
    </Button>
  );

  if (report.approved) {
    return (
      <Section title="Raport">
        <p className="max-w-prose">{report.summary}</p>
        <h3 className="mt-5 mb-2 font-semibold">Wnioski na następny raz</h3>
        <ol className="max-w-prose list-decimal space-y-1.5 pl-5">{report.lessons.map((lesson) => <li key={lesson}>{lesson}</li>)}</ol>
        <p className="mt-5 text-sm text-muted-foreground">Agent weźmie te wnioski pod uwagę przy kolejnych planach.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {download}
          <Button variant="ghost" disabled={pending} onClick={() => run(() => reopenReportAction(eventId), "Raport znów można poprawić")}>
            <Undo2 aria-hidden /> Cofnij zatwierdzenie
          </Button>
        </div>
      </Section>
    );
  }

  const approve = () => {
    const result = reportTextSchema.safeParse({ summary, lessons });
    if (!result.success) return void toast.error(firstIssue(result.error));
    run(() => approveReportAction(eventId, result.data), "Raport zatwierdzony");
  };

  return (
    <Section title="Raport do sprawdzenia">
      <div className="space-y-5">
        <Notice>{report.modelName ? `Napisał to model ${report.modelName}. ` : ""}Popraw, co trzeba, i zatwierdź. Dopiero wtedy wnioski wpłyną na kolejne plany.</Notice>
        {report.unknown.length > 0 && (
          <Notice tone="warning" title="Sprawdź liczby">W tekście są liczby, których nie ma w wynikach: {report.unknown.join(", ")}.</Notice>
        )}
        <Field id="summary" label="Podsumowanie">
          <Textarea id="summary" value={summary} maxLength={1500} onChange={(event) => setSummary(event.target.value)} />
        </Field>
        {lessons.map((lesson, index) => (
          <Field key={index} id={`lesson-${index}`} label={`Wniosek ${index + 1}`}>
            <Textarea
              id={`lesson-${index}`} className="min-h-16" value={lesson} maxLength={400}
              onChange={(event) => setLessons(lessons.map((item, position) => (position === index ? event.target.value : item)))}
            />
          </Field>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending} onClick={approve}>Zatwierdź raport</Button>
          <Button variant="outline" disabled={pending} onClick={onRegenerate}>Wygeneruj ponownie</Button>
          {download}
        </div>
      </div>
    </Section>
  );
}

interface ResultsFormProps {
  eventId: string;
  channels: ChannelId[];
  initial?: ReportInput;
  onCancel?: () => void;
  onSaved: () => void;
}

/** Puste pole to „nie wiem”, więc zapisujemy null zamiast zera. Przecinek działa jak kropka. */
const toNumber = (value: string) => (value.trim() ? Number(value.replace(/\s/g, "").replace(",", ".")) : null);
const toText = (value: number | null | undefined) => value?.toString().replace(".", ",") ?? "";

function ResultsForm({ eventId, channels, initial, onCancel, onSaved }: ResultsFormProps) {
  const { pending, run } = useAction();
  const [error, setError] = useState("");
  const [values, setValues] = useState<Record<string, string>>(() => ({
    attendance: toText(initial?.attendance),
    notes: initial?.notes ?? "",
    hoursWithout: toText(initial?.hoursWithout),
    hoursWith: toText(initial?.hoursWith),
    ...Object.fromEntries(
      initial?.channelResults.flatMap(({ channel, reach, engagement }) => [
        [`${channel}-reach`, toText(reach)],
        [`${channel}-engagement`, toText(engagement)],
      ]) ?? [],
    ),
  }));
  const input = (id: string) => ({
    id,
    value: values[id] ?? "",
    onChange: (event: { target: { value: string } }) => setValues((previous) => ({ ...previous, [id]: event.target.value })),
  });

  const save = () => {
    const result = reportSchema.safeParse({
      attendance: toNumber(values.attendance),
      notes: values.notes,
      hoursWithout: toNumber(values.hoursWithout),
      hoursWith: toNumber(values.hoursWith),
      channelResults: channels.map((channel) => ({
        channel,
        reach: toNumber(values[`${channel}-reach`] ?? ""),
        engagement: toNumber(values[`${channel}-engagement`] ?? ""),
      })),
    });
    if (!result.success) return setError(firstIssue(result.error));
    setError("");
    run(() => saveReportAction(eventId, result.data), "Wyniki zapisane", onSaved);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Section title="Wyniki wydarzenia">
        <div className="space-y-7">
          <div className="max-w-xs">
            <Field id="attendance" label="Ile osób przyszło?"><Input inputMode="numeric" {...input("attendance")} /></Field>
          </div>

          <fieldset>
            <legend className="font-semibold">Wyniki kanałów</legend>
            <p className="mb-3 text-sm text-muted-foreground">Zsumuj wszystkie posty z kanału. Zostaw puste pole, jeśli nie masz danych.</p>
            <div className="space-y-3">
              {channels.map((channel) => (
                <div key={channel} role="group" aria-label={CHANNELS[channel].label} className="grid grid-cols-2 items-end gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_9rem_9rem]">
                  <p className="col-span-2 font-medium sm:col-span-1 sm:self-center">{CHANNELS[channel].label}</p>
                  <Field id={`${channel}-reach`} label="Zasięg"><Input inputMode="numeric" {...input(`${channel}-reach`)} /></Field>
                  <Field id={`${channel}-engagement`} label="Reakcje"><Input inputMode="numeric" {...input(`${channel}-engagement`)} /></Field>
                </div>
              ))}
            </div>
          </fieldset>

          <Field id="notes" label="Co się sprawdziło, a co nie? (opcjonalnie)" hint="Nie wpisuj danych osobowych uczestników.">
            <Textarea maxLength={2000} aria-describedby="notes-hint" {...input("notes")} />
          </Field>
          {containsPersonalData(values.notes) && <Notice tone="warning">Wygląda na to, że są tu dane osobowe. Usuń je, jeśli dotyczą uczestników.</Notice>}

          <fieldset>
            <legend className="font-semibold">Krótka ankieta: ile czasu oszczędziliście?</legend>
            <p className="mb-3 text-sm text-muted-foreground">Wpisz szacunkową liczbę godzin pracy całego zespołu nad planem i treściami, np. 2,5.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="hoursWithout" label="Ile zajęłoby to bez PromoPilota?"><Input inputMode="decimal" {...input("hoursWithout")} /></Field>
              <Field id="hoursWith" label="Ile zajęło z PromoPilotem?"><Input inputMode="decimal" {...input("hoursWith")} /></Field>
            </div>
          </fieldset>

          {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" size="lg" disabled={pending}>{pending ? "Zapisuję…" : "Zapisz wyniki i napisz raport"}</Button>
            {onCancel && <Button type="button" size="lg" variant="outline" onClick={onCancel}>Anuluj</Button>}
          </div>
        </div>
      </Section>
    </form>
  );
}
