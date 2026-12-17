"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { deleteTaskAction, setTaskStatusAction } from "@/app/actions/campaign";
import { ConfirmButton } from "@/components/common/confirm-button";
import { ChannelBadge, NativeSelect } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import type { ChannelId } from "@/domain/channels";
import { formatShortDate, toDateInput } from "@/domain/dates";
import { TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@/domain/schemas";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { TaskDialog, type MemberOption } from "./task-dialog";

export interface TaskView {
  id: string;
  title: string;
  description: string;
  channel: string;
  status: string;
  dueAt: Date;
  assigneeId: string | null;
  assignee: { name: string } | null;
  event?: { id: string; name: string };
}

interface TaskRowProps {
  task: TaskView;
  /** Dzisiejszy dzień „2026-05-14” z serwera, żeby zaległości były oznaczone tak samo wszędzie. */
  today: string;
  /** Gdy podane, zadanie można edytować i usunąć. */
  members?: MemberOption[];
}

export function TaskRow({ task, today, members }: TaskRowProps) {
  const { pending, run } = useAction();
  const day = toDateInput(task.dueAt);
  const done = task.status === "DONE";
  const overdue = !done && day < today;

  return (
    <li className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <p className={cn("font-medium", done && "text-muted-foreground line-through")}>{task.title}</p>
        {task.description && <p className="text-sm text-muted-foreground">{task.description}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
          <ChannelBadge channel={task.channel} />
          <span className={cn(overdue && "font-semibold text-destructive")}>
            {formatShortDate(task.dueAt)}
            {overdue && " (po terminie)"}
          </span>
          <span>{task.assignee?.name ?? "Nieprzypisane"}</span>
          {task.event && (
            <Link href={`/wydarzenia/${task.event.id}?karta=zadania`} className="text-link underline-offset-4 hover:underline">
              {task.event.name}
            </Link>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <NativeSelect
          className="sm:w-36"
          aria-label={`Status zadania: ${task.title}`}
          value={task.status}
          disabled={pending}
          onChange={(event) => run(() => setTaskStatusAction(task.id, event.target.value as TaskStatus), "Zmieniono status")}
        >
          {TASK_STATUSES.map((status) => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}
        </NativeSelect>
        {members && (
          <>
            <TaskDialog
              members={members}
              target={{ taskId: task.id }}
              initial={{
                title: task.title, description: task.description, channel: task.channel as ChannelId, date: day, assigneeId: task.assigneeId,
              }}
              trigger={<Button variant="ghost" size="icon" aria-label={`Edytuj zadanie: ${task.title}`}><Pencil aria-hidden /></Button>}
            />
            <ConfirmButton
              variant="ghost"
              size="icon"
              aria-label={`Usuń zadanie: ${task.title}`}
              title="Usunąć zadanie?"
              description={`„${task.title}” zniknie z harmonogramu.`}
              confirmLabel="Usuń zadanie"
              onConfirm={() => run(() => deleteTaskAction(task.id), "Usunięto zadanie")}
            >
              <Trash2 aria-hidden />
            </ConfirmButton>
          </>
        )}
      </div>
    </li>
  );
}
