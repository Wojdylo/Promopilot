import { CalendarDays, ListChecks, MapPin, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { modelLabel } from "@/agent/models";
import { generationQueue } from "@/agent/queue";
import { EmptyState, PageHeader, Section } from "@/components/common/ui-blocks";
import { ActiveJobs } from "@/components/events/active-jobs";
import { DeleteEventButton } from "@/components/events/delete-event-button";
import { PlanTab } from "@/components/events/plan-tab";
import type { PostView } from "@/components/events/post-card";
import { PostsTab } from "@/components/events/posts-tab";
import { ReportTab } from "@/components/events/report-tab";
import { TaskDialog, type MemberOption } from "@/components/tasks/task-dialog";
import { TaskRow } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import { CHANNELS, isChannelId, parseChannels } from "@/domain/channels";
import { formatDateTime, toDateInput } from "@/domain/dates";
import { checkFacts, findPlaceholders } from "@/domain/fact-check";
import { getActiveMembers } from "@/domain/members";
import { getPlans } from "@/domain/plans";
import { getReport } from "@/domain/reports";
import type { Event } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requirePageMember } from "@/lib/session";
import { cn } from "@/lib/utils";

const TABS = { plan: "Plan", zadania: "Zadania", posty: "Posty", raport: "Raport" } as const;
type Tab = keyof typeof TABS;

export async function generateMetadata({ params }: PageProps<"/wydarzenia/[id]">): Promise<Metadata> {
  const { id } = await params;
  const event = await db.event.findUnique({ where: { id }, select: { name: true } });
  return { title: event?.name ?? "Wydarzenie" };
}

export default async function EventPage({ params, searchParams }: PageProps<"/wydarzenia/[id]">) {
  const member = await requirePageMember();
  const { id } = await params;
  const query = await searchParams;
  const event = await db.event.findUnique({ where: { id } });
  if (!event) notFound();

  const tab: Tab = typeof query.karta === "string" && query.karta in TABS ? (query.karta as Tab) : "plan";
  const members = await getActiveMembers();
  const isPast = event.startsAt < new Date();

  return (
    <>
      <PageHeader
        title={event.name}
        description={
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span className="flex items-center gap-2"><CalendarDays aria-hidden className="size-4 shrink-0" />{formatDateTime(event.startsAt)}</span>
            <span className="flex items-center gap-2"><MapPin aria-hidden className="size-4 shrink-0" />{event.location}</span>
          </div>
        }
        action={
          <div className="flex gap-2">
            <Button asChild variant="outline"><Link href={`/wydarzenia/${id}/edycja`}><Pencil aria-hidden /> Edytuj</Link></Button>
            {member.role === "ADMIN" && <DeleteEventButton id={id} name={event.name} />}
          </div>
        }
      />

      <nav aria-label="Części wydarzenia" className="mb-6 flex gap-1 overflow-x-auto border-b">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <Link
            key={key}
            href={`/wydarzenia/${id}?karta=${key}`}
            scroll={false}
            aria-current={tab === key ? "page" : undefined}
            className={cn(
              "-mb-px flex h-11 items-center border-b-2 px-4 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset",
              tab === key ? "border-primary text-link" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {TABS[key]}
          </Link>
        ))}
      </nav>

      <ActiveJobs count={generationQueue.activeFor(id).length} />
      {tab === "plan" && <PlanSection event={event} isPast={isPast} members={members} autoStart={query.nowe === "1"} />}
      {tab === "zadania" && <TasksSection event={event} members={members} />}
      {tab === "posty" && <PostsSection event={event} />}
      {tab === "raport" && <ReportSection event={event} isPast={isPast} />}
    </>
  );
}

async function PlanSection({ event, isPast, members, autoStart }: { event: Event; isPast: boolean; members: MemberOption[]; autoStart: boolean }) {
  const { proposal, approved } = await getPlans(event.id);
  return (
    <PlanTab
      eventId={event.id}
      startsAt={event.startsAt}
      isPast={isPast}
      members={members}
      autoStart={autoStart && !proposal && !approved}
      proposal={
        proposal && {
          id: proposal.id,
          slogans: proposal.slogans,
          keyMessages: proposal.keyMessages,
          proposedTasks: proposal.proposedTasks,
          modelName: modelLabel(proposal.model),
        }
      }
      approved={approved && { chosenSlogan: approved.chosenSlogan, keyMessages: approved.keyMessages }}
    />
  );
}

async function TasksSection({ event, members }: { event: Event; members: MemberOption[] }) {
  const tasks = await db.task.findMany({
    where: { eventId: event.id },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    include: { assignee: { select: { name: true } } },
  });
  const today = toDateInput(new Date());
  return (
    <Section
      title="Zadania"
      action={
        <TaskDialog
          members={members}
          target={{ eventId: event.id }}
          initial={{ title: "", description: "", channel: parseChannels(event.channels)[0] ?? "instagram", date: today, assigneeId: null }}
          trigger={<Button size="sm"><Plus aria-hidden /> Dodaj zadanie</Button>}
        />
      }
    >
      {tasks.length ? (
        <ul className="space-y-3">{tasks.map((task) => <TaskRow key={task.id} task={task} today={today} members={members} />)}</ul>
      ) : (
        <EmptyState icon={ListChecks} title="Nie ma jeszcze zadań"><p>Pojawią się po zatwierdzeniu planu. Możesz też dodać je ręcznie.</p></EmptyState>
      )}
    </Section>
  );
}

const ACTION_LABELS: Record<string, string> = { SHORTER: "krótsza", FORMAL: "bardziej formalna", ENERGY: "więcej energii", REGENERATE: "napisana od nowa" };

function describeOrigin(version: { author: string; action: string; model: string | null; durationMs: number | null }): string {
  if (version.author !== "AI") return "Wersja poprawiona ręcznie";
  const parts = [version.model ? modelLabel(version.model) : "Model AI", ACTION_LABELS[version.action]];
  if (version.durationMs) parts.push(`${Math.max(1, Math.round(version.durationMs / 1000))} s`);
  return parts.filter(Boolean).join(", ");
}

async function PostsSection({ event }: { event: Event }) {
  const rows = await db.post.findMany({
    where: { eventId: event.id },
    orderBy: { createdAt: "desc" },
    include: { versions: { orderBy: { number: "desc" } }, approvedBy: { select: { name: true } } },
  });
  const posts: PostView[] = rows
    .filter((post) => post.versions.length)
    .map((post) => {
      const [current, ...older] = post.versions;
      const gaps = findPlaceholders(current.content).map((gap) => `Uzupełnij: ${gap}`);
      return {
        id: post.id,
        channel: post.channel,
        title: isChannelId(post.channel) ? CHANNELS[post.channel].material : "Post",
        approved: post.status === "APPROVED",
        approvedBy: post.approvedBy?.name ?? null,
        versionId: current.id,
        content: current.content,
        origin: describeOrigin(current),
        warnings: post.status === "APPROVED" ? [] : [...new Set([...gaps, ...checkFacts(current.content, event)])],
        older: older.map((version) => ({ id: version.id, content: version.content, origin: describeOrigin(version) })),
      };
    });
  return <PostsTab eventId={event.id} channels={parseChannels(event.channels)} posts={posts} />;
}

async function ReportSection({ event, isPast }: { event: Event; isPast: boolean }) {
  if (!isPast) {
    return (
      <EmptyState icon={ListChecks} title="Raport powstanie po wydarzeniu">
        <p>Po {formatDateTime(event.startsAt)} wpiszesz tu frekwencję i wyniki postów, a agent przygotuje podsumowanie i wnioski.</p>
      </EmptyState>
    );
  }
  const report = await getReport(event.id);
  return (
    <ReportTab
      eventId={event.id}
      channels={parseChannels(event.channels)}
      report={
        report && {
          input: {
            attendance: report.attendance,
            channelResults: report.results,
            notes: report.notes,
            hoursWithout: report.minutesWithout === null ? null : report.minutesWithout / 60,
            hoursWith: report.minutesWith === null ? null : report.minutesWith / 60,
          },
          facts: report.facts,
          summary: report.summary,
          lessons: report.lessons,
          approved: report.status === "APPROVED",
          modelName: report.model && modelLabel(report.model),
          unknown: report.unknown,
          version: report.updatedAt.toISOString(),
        }
      }
    />
  );
}
