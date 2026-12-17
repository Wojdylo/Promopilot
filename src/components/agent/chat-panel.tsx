"use client";

import { MessageCircle, SendHorizontal, Trash2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { clearChatAction } from "@/app/actions/agent";
import { ConfirmButton } from "@/components/common/confirm-button";
import { JobProgress } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { ChatMessageView } from "@/domain/chat";
import { useAction } from "@/hooks/use-action";
import { useJob } from "@/hooks/use-job";
import { cn } from "@/lib/utils";
import { ProposalCard } from "./proposal-card";

const EVENT_PATH = /^\/wydarzenia\/(?!nowe(?:\/|$))([^/]+)/;

const IDEAS = {
  event: ["Co zostało do zrobienia?", "Napisz post na Instagram", "Jakie wnioski mamy z poprzednich wydarzeń?"],
  general: ["Co mam do zrobienia?", "Jakie wydarzenia nas czekają?", "Jakie wnioski mamy z poprzednich wydarzeń?"],
};

/** Czat z agentem dostępny na każdym ekranie. Na stronie wydarzenia zna jego kontekst. */
export function ChatPanel() {
  const [open, setOpen] = useState(false);
  const eventId = usePathname().match(EVENT_PATH)?.[1] ?? null;
  return (
    // Panel nie blokuje strony, żeby można było na nią patrzeć w trakcie rozmowy.
    <Dialog.Root open={open} onOpenChange={setOpen} modal={false}>
      <Dialog.Trigger asChild>
        <Button size="lg" className={cn("fixed right-4 bottom-20 z-40 size-14 rounded-full px-0 shadow-lg sm:h-11 sm:w-auto sm:px-5 lg:bottom-6", open && "invisible")}>
          <MessageCircle aria-hidden className="size-6 sm:size-4" />
          <span className="sr-only sm:not-sr-only">Zapytaj agenta</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby="chat-opis"
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l bg-background shadow-xl outline-none data-open:animate-in data-open:slide-in-from-right-8 sm:w-[26rem]"
        >
          {/* Każde wydarzenie ma osobną rozmowę, więc zmiana strony zaczyna panel od nowa. */}
          <Conversation key={eventId ?? "ogolna"} eventId={eventId} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Conversation({ eventId }: { eventId: string | null }) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessageView[] | null>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState("");
  const [failure, setFailure] = useState("");
  const job = useJob();
  const { run } = useAction();
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const response = await fetch(`/api/chat${eventId ? `?wydarzenie=${eventId}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (response?.ok) return (await response.json()) as ChatMessageView[];
    toast.error("Nie udało się wczytać rozmowy. Sprawdź połączenie z aplikacją.");
    return [];
  }, [eventId]);

  const refresh = async () => setMessages(await load());

  useEffect(() => {
    let active = true;
    void load().then((list) => active && setMessages(list));
    return () => {
      active = false;
    };
  }, [load]);

  // Klamry są potrzebne: nowe przeglądarki zwracają tu obietnicę, a React uznałby ją za funkcję sprzątającą.
  useEffect(() => {
    void end.current?.scrollIntoView({ block: "end" });
  }, [messages, sent, failure, job.status, job.partial]);

  const send = async (value: string) => {
    const message = value.trim();
    if (!message || job.running) return;
    setSent(message);
    setText("");
    setFailure("");
    const error = await job.run("/api/chat", { eventId, text: message });
    await refresh();
    setSent("");
    if (error) {
      setFailure(error);
      // Nie nadpisujemy tego, co ktoś zdążył wpisać w międzyczasie.
      setText((current) => current || message);
    }
    router.refresh();
  };

  return (
    <>
      <div className="flex items-start justify-between gap-2 border-b bg-card p-4">
        <div>
          <Dialog.Title className="font-semibold">Agent PromoPilot</Dialog.Title>
          <p id="chat-opis" className="text-sm text-muted-foreground">
            {eventId ? "Znam otwarte wydarzenie. Zmiany zawsze zatwierdzasz Ty." : "Otwórz wydarzenie, żebym znał jego szczegóły."}
          </p>
        </div>
        <div className="flex shrink-0">
          {Boolean(messages?.length) && (
            <ConfirmButton
              variant="ghost" size="icon" disabled={job.running} aria-label="Usuń rozmowę"
              title="Usunąć rozmowę?" description="Wiadomości znikną, a niezatwierdzone propozycje z tej rozmowy zostaną odrzucone."
              confirmLabel="Usuń rozmowę"
              onConfirm={() => run(() => clearChatAction(eventId), "Usunięto rozmowę", () => setMessages([]))}
            >
              <Trash2 aria-hidden />
            </ConfirmButton>
          )}
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Zamknij czat"><X aria-hidden /></Button>
          </Dialog.Close>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4" tabIndex={0} role="region" aria-label="Rozmowa">
        {!messages && <Skeleton className="h-24 rounded-xl" />}
        {messages?.length === 0 && !sent && !failure && (
          <div className="space-y-3 py-4">
            <p className="text-sm text-muted-foreground">Zapytaj o zadania i posty albo poproś o zmianę w harmonogramie. Na początek:</p>
            {(eventId ? IDEAS.event : IDEAS.general).map((idea) => (
              <Button key={idea} variant="outline" className="h-auto w-full justify-start py-2.5 text-left whitespace-normal" onClick={() => void send(idea)}>
                {idea}
              </Button>
            ))}
          </div>
        )}
        {messages?.map((message) => (
          <div key={message.id} className="space-y-3">
            <Bubble own={message.role === "USER"}>{message.content}</Bubble>
            {message.proposals.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} onDecided={() => void refresh()} />)}
          </div>
        ))}
        {sent && <Bubble own>{sent}</Bubble>}
        {job.running && <JobProgress status={job.status} partial={job.partial} />}
        {failure && (
          <p role="alert" className="rounded-xl border border-destructive/40 bg-card px-4 py-2.5 text-sm text-destructive">
            {failure} Twoja wiadomość czeka w polu poniżej.
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className="flex items-end gap-2 border-t bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <Textarea
          aria-label="Wiadomość do agenta"
          placeholder="Napisz wiadomość"
          className="max-h-40 min-h-11"
          maxLength={1500}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send(text);
            }
          }}
        />
        <Button type="submit" size="icon" className="size-11" disabled={job.running || !text.trim()} aria-label="Wyślij"><SendHorizontal aria-hidden /></Button>
      </form>
    </>
  );
}

const Bubble = ({ own, children }: { own?: boolean; children: string }) => (
  <div className={cn("max-w-[90%] rounded-2xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap", own ? "ml-auto w-fit bg-primary text-primary-foreground" : "border bg-card")}>
    <span className="sr-only">{own ? "Ty: " : "Agent: "}</span>
    {children}
  </div>
);
