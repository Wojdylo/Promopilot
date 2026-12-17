"use client";

import { Check, Copy, Pencil, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { approvePostAction, deletePostAction, editPostAction, reopenPostAction } from "@/app/actions/campaign";
import type { RewriteAction } from "@/agent/posts";
import { ConfirmButton } from "@/components/common/confirm-button";
import { JobProgress, Notice, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { useJob } from "@/hooks/use-job";

export interface PostView {
  id: string;
  channel: string;
  title: string;
  approved: boolean;
  approvedBy: string | null;
  versionId: string;
  content: string;
  /** Kto napisał bieżącą wersję, np. „Qwen 2.5 7B, 12 s” albo „Poprawione ręcznie”. */
  origin: string;
  warnings: string[];
  older: { id: string; content: string; origin: string }[];
}

const REWRITES: { action: RewriteAction; label: string }[] = [
  { action: "SHORTER", label: "Krótszy" },
  { action: "FORMAL", label: "Bardziej formalny" },
  { action: "ENERGY", label: "Więcej energii" },
];

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Skopiowano treść");
  } catch {
    toast.error("Przeglądarka nie pozwoliła skopiować. Zaznacz tekst i skopiuj go ręcznie.");
  }
}

export function PostCard({ post }: { post: PostView }) {
  const router = useRouter();
  const job = useJob();
  const { pending, run } = useAction();
  const [draft, setDraft] = useState<string | null>(null);
  const busy = pending || job.running;

  const rewrite = async (action: RewriteAction) => {
    const error = await job.run(`/api/posts/${post.id}/rewrite`, { action });
    if (error) toast.error(error);
    else toast.success("Nowa wersja jest gotowa");
    router.refresh();
  };

  return (
    <Section
      title={post.title}
      aria-label={post.title}
      action={
        <span className={post.approved ? "rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-success" : "rounded-full bg-muted px-3 py-1 text-sm font-medium text-muted-foreground"}>
          {post.approved ? "Zatwierdzony" : "Szkic"}
        </span>
      }
    >
      <div className="space-y-4">
        {job.running ? (
          <JobProgress status={job.status} partial={job.partial} />
        ) : draft !== null ? (
          <div className="space-y-3">
            <Textarea aria-label={`Treść: ${post.title}`} value={draft} maxLength={6000} onChange={(event) => setDraft(event.target.value)} className="min-h-48" autoFocus />
            <div className="flex gap-2">
              <Button disabled={pending || !draft.trim()} onClick={() => run(() => editPostAction(post.id, draft), "Zapisano treść", () => setDraft(null))}>Zapisz</Button>
              <Button variant="outline" disabled={pending} onClick={() => setDraft(null)}>Anuluj</Button>
            </div>
          </div>
        ) : (
          <p className="rounded-xl bg-muted p-4 text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap">{post.content}</p>
        )}

        {post.warnings.length > 0 && draft === null && !job.running && (
          <Notice tone="warning" title="Sprawdź przed zatwierdzeniem">
            <ul className="list-disc space-y-1 pl-4">{post.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          </Notice>
        )}

        {draft === null && (
          <div className="flex flex-wrap gap-2">
            <Button variant={post.approved ? "default" : "outline"} disabled={busy} onClick={() => copy(post.content)}><Copy aria-hidden /> Kopiuj</Button>
            {post.approved ? (
              <Button variant="outline" disabled={busy} onClick={() => run(() => reopenPostAction(post.id), "Post znów jest szkicem")}><Undo2 aria-hidden /> Cofnij zatwierdzenie</Button>
            ) : (
              <>
                <Button disabled={busy} className="order-first" onClick={() => run(() => approvePostAction(post.id, post.versionId), "Post zatwierdzony")}><Check aria-hidden /> Zatwierdź</Button>
                <Button variant="outline" disabled={busy} onClick={() => setDraft(post.content)}><Pencil aria-hidden /> Edytuj</Button>
                <Button variant="outline" disabled={busy} onClick={() => rewrite("REGENERATE")}><RefreshCw aria-hidden /> Wygeneruj ponownie</Button>
                {REWRITES.map(({ action, label }) => (
                  <Button key={action} variant="outline" disabled={busy} onClick={() => rewrite(action)}>{label}</Button>
                ))}
                <ConfirmButton
                  variant="ghost" size="icon" disabled={busy} aria-label={`Usuń szkic: ${post.title}`}
                  title="Usunąć szkic?" description="Zniknie razem ze wszystkimi wersjami." confirmLabel="Usuń szkic"
                  onConfirm={() => run(() => deletePostAction(post.id), "Usunięto szkic")}
                >
                  <Trash2 aria-hidden />
                </ConfirmButton>
              </>
            )}
          </div>
        )}

        <p className="text-sm text-muted-foreground">
          {post.origin}
          {post.approvedBy && ` · zatwierdza: ${post.approvedBy}`}
        </p>
        {post.older.length > 0 && (
          <details className="text-sm">
            <summary className="w-fit cursor-pointer rounded py-1 font-medium text-link">Poprzednie wersje ({post.older.length})</summary>
            <ol className="mt-3 space-y-3">
              {post.older.map((version) => (
                <li key={version.id} className="rounded-xl border p-4">
                  <div className="mb-2 flex items-center justify-between gap-2 text-muted-foreground">
                    {version.origin}
                    <Button size="sm" variant="ghost" onClick={() => copy(version.content)}><Copy aria-hidden /> Kopiuj</Button>
                  </div>
                  <p className="break-words whitespace-pre-wrap">{version.content}</p>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </Section>
  );
}
