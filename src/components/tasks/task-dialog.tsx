"use client";

import { useState, type ReactNode } from "react";
import { createTaskAction, updateTaskAction } from "@/app/actions/campaign";
import { Field, NativeSelect } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, CHANNEL_IDS } from "@/domain/channels";
import { taskSchema, type TaskInput } from "@/domain/schemas";
import { useAction } from "@/hooks/use-action";

export interface MemberOption {
  id: string;
  name: string;
}

interface TaskDialogProps {
  trigger: ReactNode;
  members: MemberOption[];
  initial: TaskInput;
  /** Podaj `taskId`, żeby edytować, albo `eventId`, żeby dodać nowe zadanie. */
  target: { taskId: string } | { eventId: string };
}

export function TaskDialog({ trigger, members, initial, target }: TaskDialogProps) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof TaskInput, string>>>({});
  const { pending, run } = useAction();
  const isNew = "eventId" in target;

  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const save = () => {
    const result = taskSchema.safeParse(values);
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message])));
      return;
    }
    run(
      () => ("eventId" in target ? createTaskAction(target.eventId, result.data) : updateTaskAction(target.taskId, result.data)),
      isNew ? "Dodano zadanie" : "Zapisano zadanie",
      () => setOpen(false),
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Przy każdym otwarciu zaczynamy od aktualnych danych.
        if (next) {
          setValues(initial);
          setErrors({});
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? "Nowe zadanie" : "Edycja zadania"}</DialogTitle>
          <DialogDescription>Zadanie pojawi się w harmonogramie u przypisanej osoby.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Field id="task-title" label="Nazwa zadania" error={errors.title}>
            <Input id="task-title" value={values.title} maxLength={120} aria-invalid={Boolean(errors.title)} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field id="task-description" label="Opis (opcjonalnie)" error={errors.description}>
            <Textarea id="task-description" value={values.description} maxLength={600} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="task-channel" label="Kanał">
              <NativeSelect id="task-channel" value={values.channel} onChange={(e) => set("channel", e.target.value as TaskInput["channel"])}>
                {CHANNEL_IDS.map((id) => <option key={id} value={id}>{CHANNELS[id].label}</option>)}
              </NativeSelect>
            </Field>
            <Field id="task-date" label="Termin" error={errors.date}>
              <Input id="task-date" type="date" value={values.date} aria-invalid={Boolean(errors.date)} onChange={(e) => set("date", e.target.value)} />
            </Field>
          </div>
          <Field id="task-assignee" label="Osoba odpowiedzialna">
            <AssigneeSelect id="task-assignee" members={members} value={values.assigneeId} onChange={(id) => set("assigneeId", id)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Anuluj</Button>
            <Button type="submit" disabled={pending}>{pending ? "Zapisuję…" : "Zapisz"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface AssigneeSelectProps {
  id: string;
  members: MemberOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  label?: string;
}

export function AssigneeSelect({ id, members, value, onChange, label }: AssigneeSelectProps) {
  // Osoba, która straciła dostęp, nadal widnieje przy swoich zadaniach.
  const missing = value && !members.some((member) => member.id === value);
  return (
    <NativeSelect id={id} aria-label={label} value={value ?? ""} onChange={(event) => onChange(event.target.value || null)}>
      <option value="">Nieprzypisane</option>
      {missing && <option value={value}>Osoba bez dostępu</option>}
      {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
    </NativeSelect>
  );
}
