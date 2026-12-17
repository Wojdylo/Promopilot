"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createEventAction, updateEventAction } from "@/app/actions/events";
import { CHANNEL_ICONS, Field, Notice, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, CHANNEL_IDS, type ChannelId } from "@/domain/channels";
import { containsPersonalData } from "@/domain/privacy";
import { eventSchema, type EventInput } from "@/domain/schemas";
import { useAction } from "@/hooks/use-action";

type FormValues = Omit<EventInput, "targetAttendance"> & { targetAttendance: string };
type Errors = Partial<Record<keyof EventInput, string>>;

const EMPTY: FormValues = {
  name: "", date: "", time: "", location: "", audience: "", goal: "", targetAttendance: "", channels: [], notes: "",
};

const STEPS: { title: string; fields: (keyof EventInput)[] }[] = [
  { title: "Co, kiedy i gdzie", fields: ["name", "date", "time", "location"] },
  { title: "Dla kogo i po co", fields: ["audience", "goal", "targetAttendance"] },
  { title: "Kanały promocji", fields: ["channels"] },
  { title: "Uwagi i podsumowanie", fields: ["notes"] },
];

const toInput = (values: FormValues): EventInput => ({
  ...values,
  targetAttendance: values.targetAttendance.trim() ? Number(values.targetAttendance) : null,
});

/** Formularz krok po kroku. Służy do dodawania i edycji wydarzenia. */
export function EventForm({ eventId, initial }: { eventId?: string; initial?: EventInput }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [values, setValues] = useState<FormValues>(
    initial ? { ...initial, targetAttendance: initial.targetAttendance?.toString() ?? "" } : EMPTY,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Po zmianie kroku czytnik ekranu i klawiatura trafiają na nagłówek nowego kroku.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const goTo = (next: number) => {
    moved.current = true;
    setStep(next);
  };

  /** Sprawdza pola do podanego kroku włącznie i przenosi do pierwszego błędu. */
  const validate = (upTo: number): boolean => {
    const result = eventSchema.safeParse(toInput(values));
    const found: Errors = {};
    for (const issue of result.error?.issues ?? []) {
      const key = issue.path[0] as keyof EventInput;
      found[key] ??= issue.message;
    }
    const firstBad = STEPS.findIndex(({ fields }, index) => index <= upTo && fields.some((field) => found[field]));
    if (firstBad < 0) return true;
    setErrors(Object.fromEntries(STEPS[firstBad].fields.map((field) => [field, found[field]])));
    if (firstBad !== step) goTo(firstBad);
    return false;
  };

  const submit = () => {
    if (!validate(step)) return;
    if (step < STEPS.length - 1) return goTo(step + 1);
    if (eventId) {
      run(
        () => updateEventAction(eventId, toInput(values)),
        "Zapisano zmiany",
        () => router.push(`/wydarzenia/${eventId}`),
      );
    } else {
      run(
        () => createEventAction(toInput(values)),
        "Wydarzenie zapisane. Układam plan kampanii.",
        ({ id }) => router.push(`/wydarzenia/${id}?nowe=1`),
      );
    }
  };

  const field = (key: Exclude<keyof FormValues, "channels">, hint = false) => ({
    id: key,
    value: values[key],
    onChange: (event: { target: { value: string } }) => set(key, event.target.value),
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `${key}-error` : hint ? `${key}-hint` : undefined,
  });

  const toggleChannel = (channel: ChannelId, checked: boolean) =>
    set("channels", CHANNEL_IDS.filter((id) => (id === channel ? checked : values.channels.includes(id))));

  return (
    <form
      noValidate
      className="mx-auto max-w-2xl"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="mb-4 space-y-2">
        <p className="text-sm text-muted-foreground">Krok {step + 1} z {STEPS.length}</p>
        <Progress value={((step + 1) / STEPS.length) * 100} aria-label={`Krok ${step + 1} z ${STEPS.length}`} />
      </div>

      <Section>
        <h2 ref={heading} tabIndex={-1} className="mb-5 text-lg font-semibold outline-none">
          {STEPS[step].title}
        </h2>

        {step === 0 && (
          <div className="space-y-5">
            <Field id="name" label="Nazwa wydarzenia" error={errors.name}>
              <Input {...field("name")} maxLength={120} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="date" label="Data" error={errors.date}>
                <Input type="date" {...field("date")} />
              </Field>
              <Field id="time" label="Godzina rozpoczęcia" error={errors.time}>
                <Input type="time" {...field("time")} />
              </Field>
            </div>
            <Field id="location" label="Miejsce" hint="Na przykład: Dom kultury, sala główna" error={errors.location}>
              <Input {...field("location", true)} maxLength={160} />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <Field id="audience" label="Grupa docelowa" hint="Na przykład: miłośnicy muzyki na żywo w wieku 18-30 lat" error={errors.audience}>
              <Input {...field("audience", true)} maxLength={300} />
            </Field>
            <Field id="goal" label="Cel" hint="Co ma się udać dzięki promocji?" error={errors.goal}>
              <Input {...field("goal", true)} maxLength={300} />
            </Field>
            <Field
              id="targetAttendance"
              label="Docelowa liczba uczestników (opcjonalnie)"
              hint="Przyda się później do porównania celu z wynikiem."
              error={errors.targetAttendance}
            >
              <Input inputMode="numeric" {...field("targetAttendance", true)} />
            </Field>
          </div>
        )}

        {step === 2 && (
          <fieldset aria-describedby={errors.channels ? "channels-error" : undefined}>
            <legend className="mb-3 text-sm text-muted-foreground">Dla wybranych kanałów powstaną działania w planie i szkice treści.</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {CHANNEL_IDS.map((id) => {
                const Icon = CHANNEL_ICONS[id];
                return (
                  <label
                    key={id}
                    className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-brand-soft"
                  >
                    <Checkbox checked={values.channels.includes(id)} onCheckedChange={(checked) => toggleChannel(id, checked === true)} />
                    <Icon aria-hidden className="size-5 text-link" />
                    <span className="font-medium">{CHANNELS[id].label}</span>
                  </label>
                );
              })}
            </div>
            {errors.channels && (
              <p id="channels-error" role="alert" className="mt-3 text-sm font-medium text-destructive">{errors.channels}</p>
            )}
          </fieldset>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <Field
              id="notes"
              label="Uwagi (opcjonalnie)"
              hint="Program, goście, zasady wejścia, ceny biletów. Model użyje tylko tego, co tu wpiszesz. Nie podawaj danych osobowych uczestników."
              error={errors.notes}
            >
              <Textarea {...field("notes", true)} rows={6} maxLength={2000} />
            </Field>
            {containsPersonalData(values.notes) && (
              <Notice tone="warning" title="Wygląda na to, że są tu dane osobowe">
                E-maile, telefony i numery PESEL zostaną ukryte przed modelem. Jeśli dotyczą uczestników, usuń je z uwag.
              </Notice>
            )}
            <dl className="grid gap-3 rounded-xl bg-muted p-4 text-sm sm:grid-cols-2">
              <Summary label="Wydarzenie" value={values.name} />
              <Summary label="Termin" value={`${values.date}, ${values.time}`} />
              <Summary label="Miejsce" value={values.location} />
              <Summary label="Grupa docelowa" value={values.audience} />
              <Summary label="Cel" value={values.goal} />
              <Summary label="Kanały" value={values.channels.map((id) => CHANNELS[id].label).join(", ")} />
            </dl>
          </div>
        )}
      </Section>

      <div className="mt-4 flex justify-between gap-3">
        <Button type="button" variant="outline" size="lg" onClick={() => (step ? goTo(step - 1) : router.back())} disabled={pending}>
          {step ? "Wstecz" : "Anuluj"}
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Zapisuję…" : step < STEPS.length - 1 ? "Dalej" : eventId ? "Zapisz zmiany" : "Zapisz i zaproponuj plan"}
        </Button>
      </div>
    </form>
  );
}

const Summary = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-medium break-words">{value}</dd>
  </div>
);
