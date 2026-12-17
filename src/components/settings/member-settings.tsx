"use client";

import { Pencil, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { saveMemberAction, setMemberActiveAction } from "@/app/actions/settings";
import { ConfirmButton } from "@/components/common/confirm-button";
import { Field, NativeSelect, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { firstIssue, memberSchema, type MemberInput } from "@/domain/schemas";
import { useAction } from "@/hooks/use-action";

interface MemberRow extends MemberInput {
  id: string;
  active: boolean;
  isDemo: boolean;
}

const EMPTY: MemberInput = { name: "", email: "", role: "MEMBER", jobTitle: "" };

/** Lista osób, które mogą się zalogować. */
export function MemberSettings({ members }: { members: MemberRow[] }) {
  const { pending, run } = useAction();
  return (
    <Section
      title="Członkowie zespołu"
      action={<MemberDialog id={null} initial={EMPTY} trigger={<Button size="sm"><Plus aria-hidden /> Dodaj osobę</Button>} />}
    >
      <p className="mb-4 text-sm text-muted-foreground">Zalogować mogą się tylko osoby z tej listy, kontem Google z podanym adresem.</p>
      <ul className="divide-y">
        {members.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-medium">
                {member.name}
                {member.role === "ADMIN" && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-secondary-foreground">Administrator</span>}
                {member.isDemo && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Przykład</span>}
                {!member.active && <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning">Bez dostępu</span>}
              </p>
              <p className="text-sm break-all text-muted-foreground">{[member.email, member.jobTitle].filter(Boolean).join(", ")}</p>
            </div>
            <div className="flex gap-1">
              <MemberDialog
                id={member.id}
                initial={{ name: member.name, email: member.email, role: member.role, jobTitle: member.jobTitle }}
                trigger={<Button variant="ghost" size="icon" aria-label={`Edytuj: ${member.name}`}><Pencil aria-hidden /></Button>}
              />
              {member.active ? (
                <ConfirmButton
                  variant="ghost" size="sm" className="h-10" disabled={pending}
                  title="Odebrać dostęp?" description={`${member.name} nie zaloguje się do aplikacji. Historia i zadania zostaną.`} confirmLabel="Odbierz dostęp"
                  onConfirm={() => run(() => setMemberActiveAction(member.id, false), "Odebrano dostęp")}
                >
                  Odbierz dostęp
                </ConfirmButton>
              ) : (
                <Button variant="outline" size="sm" className="h-10" disabled={pending} onClick={() => run(() => setMemberActiveAction(member.id, true), "Przywrócono dostęp")}>
                  Przywróć dostęp
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function MemberDialog({ id, initial, trigger }: { id: string | null; initial: MemberInput; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  const { pending, run } = useAction();

  const save = () => {
    const result = memberSchema.safeParse(values);
    if (!result.success) return setError(firstIssue(result.error));
    setError("");
    run(() => saveMemberAction(id, result.data), id ? "Zapisano zmiany" : "Dodano osobę", () => setOpen(false));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setValues(initial);
          setError("");
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{id ? "Edycja osoby" : "Nowa osoba"}</DialogTitle>
          <DialogDescription>Adres musi być taki sam jak w koncie Google tej osoby.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Field id="member-name" label="Imię i nazwisko">
            <Input id="member-name" value={values.name} maxLength={80} onChange={(event) => setValues({ ...values, name: event.target.value })} />
          </Field>
          <Field id="member-email" label="Adres e-mail">
            <Input id="member-email" type="email" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} />
          </Field>
          <Field id="member-job" label="Funkcja (opcjonalnie)">
            <Input id="member-job" value={values.jobTitle} maxLength={60} onChange={(event) => setValues({ ...values, jobTitle: event.target.value })} />
          </Field>
          <Field id="member-role" label="Uprawnienia">
            <NativeSelect id="member-role" value={values.role} onChange={(event) => setValues({ ...values, role: event.target.value as MemberInput["role"] })}>
              <option value="MEMBER">Członek zespołu</option>
              <option value="ADMIN">Administrator</option>
            </NativeSelect>
          </Field>
          {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Anuluj</Button>
            <Button type="submit" disabled={pending}>{pending ? "Zapisuję…" : "Zapisz"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
