"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { approvePlanAction, rejectPlanAction } from "@/app/actions/campaign";
import { ConfirmButton } from "@/components/common/confirm-button";
import { ChannelBadge, EmptyState, JobProgress, Notice, Section } from "@/components/common/ui-blocks";
import { AssigneeSelect, type MemberOption } from "@/components/tasks/task-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatOffset, formatShortDate, offsetToDueDate } from "@/domain/dates";
import type { ProposedTask } from "@/domain/schemas";
import { useAction } from "@/hooks/use-action";
import { useJob } from "@/hooks/use-job";
import { plural } from "@/lib/plural";

interface Proposal {
  id: string;
  slogans: string[];
  keyMessages: string[];
  proposedTasks: ProposedTask[];
  modelName: string;
}

interface PlanTabProps {
  eventId: string;
  startsAt: Date;
  isPast: boolean;
  proposal: Proposal | null;
  approved: { chosenSlogan: string | null; keyMessages: string[] } | null;
  members: MemberOption[];
  /** Prawda zaraz po dodaniu wydarzenia: plan zaczyna powstawać sam. */
  autoStart: boolean;
}

export function PlanTab({ eventId, startsAt, isPast, proposal, approved, members, autoStart }: PlanTabProps) {
  const router = useRouter();
  const { running, status, run } = useJob();
  const started = useRef(false);

  const generate = async () => {
    const error = await run(`/api/events/${eventId}/plan`);
    if (error) toast.error(error);
    else toast.success("Propozycja planu jest gotowa");
    router.refresh();
  };

  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    // Czyścimy adres, żeby odświeżenie strony nie uruchomiło planowania drugi raz.
    window.history.replaceState(null, "", `/wydarzenia/${eventId}`);
    void generate();
  });

  return (
    <div className="space-y-6">
      {running && <JobProgress status={status} />}

      {!running && !proposal && !approved && (
        <EmptyState icon={Sparkles} title="Nie ma jeszcze planu kampanii">
          {isPast ? (
            <p>To wydarzenie już się odbyło, więc nie ma czego planować.</p>
          ) : (
            <>
              <p>Agent zaproponuje hasła, komunikaty i działania w wybranych kanałach. Zadania powstaną dopiero po Twojej zgodzie.</p>
              <Button onClick={generate}><Sparkles aria-hidden /> Zaproponuj plan</Button>
            </>
          )}
        </EmptyState>
      )}

      {!running && proposal && <ProposalReview key={proposal.id} proposal={proposal} startsAt={startsAt} members={members} onRegenerate={generate} />}

      {approved && (
        <Section
          title="Zatwierdzony plan"
          action={
            !isPast && !proposal && (
              <Button variant="outline" size="sm" disabled={running} onClick={generate}><Sparkles aria-hidden /> Zaproponuj nowy</Button>
            )
          }
        >
          <p className="text-xl font-semibold text-balance">{approved.chosenSlogan}</p>
          <h3 className="mt-5 mb-2 text-sm font-semibold">Kluczowe komunikaty</h3>
          <ul className="list-disc space-y-1 pl-5">{approved.keyMessages.map((message) => <li key={message}>{message}</li>)}</ul>
        </Section>
      )}
    </div>
  );
}

const OWN = -1;

function ProposalReview({ proposal, startsAt, members, onRegenerate }: {
  proposal: Proposal;
  startsAt: Date;
  members: MemberOption[];
  onRegenerate: () => void;
}) {
  const { pending, run } = useAction();
  const [choice, setChoice] = useState(0);
  const [ownSlogan, setOwnSlogan] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);
  const [assignees, setAssignees] = useState<Record<string, string | null>>({});

  const tasks = proposal.proposedTasks.filter((task) => !skipped.includes(task.id));
  const approve = () =>
    run(
      () =>
        approvePlanAction({
          planId: proposal.id,
          chosenSlogan: choice === OWN ? ownSlogan : proposal.slogans[choice],
          tasks: tasks.map((task) => ({ id: task.id, assigneeId: assignees[task.id] ?? null })),
        }),
      "Plan zatwierdzony, zadania są w harmonogramie",
    );

  const option = "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 has-checked:border-primary has-checked:bg-brand-soft";
  return (
    <Section title="Propozycja planu">
      <div className="space-y-7">
        <Notice>To propozycja modelu {proposal.modelName}. Nic się nie zmieni, dopóki jej nie zatwierdzisz.</Notice>

        <fieldset>
          <legend className="mb-3 font-semibold">1. Wybierz hasło przewodnie</legend>
          <div className="space-y-2">
            {proposal.slogans.map((slogan, index) => (
              <label key={slogan} className={option}>
                <input type="radio" name="slogan" className="size-4 accent-primary" checked={choice === index} onChange={() => setChoice(index)} />
                {slogan}
              </label>
            ))}
            <label className={option}>
              <input type="radio" name="slogan" className="size-4 accent-primary" checked={choice === OWN} onChange={() => setChoice(OWN)} />
              Własne hasło
            </label>
            {choice === OWN && (
              <Input aria-label="Własne hasło" maxLength={160} value={ownSlogan} onChange={(event) => setOwnSlogan(event.target.value)} autoFocus />
            )}
          </div>
        </fieldset>

        <div>
          <h3 className="mb-2 font-semibold">Kluczowe komunikaty</h3>
          <ul className="list-disc space-y-1 pl-5">{proposal.keyMessages.map((message) => <li key={message}>{message}</li>)}</ul>
        </div>

        <div>
          <h3 className="mb-1 font-semibold">2. Sprawdź działania i przypisz osoby</h3>
          <p className="mb-3 text-sm text-muted-foreground">Odznacz to, czego nie chcesz. Treść i terminy zadań poprawisz później.</p>
          <ol className="space-y-3">
            {proposal.proposedTasks.map((task) => {
              const included = !skipped.includes(task.id);
              return (
                <li key={task.id} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-[auto_1fr_13rem] sm:items-start">
                  <label className="flex items-center gap-3 sm:contents">
                    <Checkbox
                      className="sm:mt-1"
                      checked={included}
                      onCheckedChange={(checked) => setSkipped(checked ? skipped.filter((id) => id !== task.id) : [...skipped, task.id])}
                    />
                    <span className={included ? undefined : "text-muted-foreground"}>
                      <span className="block font-medium">{task.title}</span>
                      <span className="mt-1 block text-sm text-muted-foreground">{task.description}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                        <ChannelBadge channel={task.channel} />
                        {formatShortDate(offsetToDueDate(startsAt, task.offset))} ({formatOffset(task.offset)})
                      </span>
                    </span>
                  </label>
                  {included && (
                    <AssigneeSelect
                      id={`assignee-${task.id}`}
                      label={`Osoba odpowiedzialna: ${task.title}`}
                      members={members}
                      value={assignees[task.id] ?? null}
                      onChange={(id) => setAssignees({ ...assignees, [task.id]: id })}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex flex-wrap gap-3 border-t pt-5">
          <Button size="lg" disabled={pending || !tasks.length || (choice === OWN && !ownSlogan.trim())} onClick={approve}>
            Zatwierdź plan ({plural(tasks.length, "zadanie", "zadania", "zadań")})
          </Button>
          <Button size="lg" variant="outline" disabled={pending} onClick={onRegenerate}>Wygeneruj ponownie</Button>
          <ConfirmButton
            size="lg" variant="ghost" disabled={pending}
            title="Odrzucić propozycję?" description="Zniknie z tej strony. Zatwierdzony wcześniej plan i zadania zostają bez zmian." confirmLabel="Odrzuć"
            onConfirm={() => run(() => rejectPlanAction(proposal.id), "Propozycja odrzucona")}
          >
            Odrzuć
          </ConfirmButton>
        </div>
      </div>
    </Section>
  );
}
