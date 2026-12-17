import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Camera, Clapperboard, Image as ImageIcon, LoaderCircle, Mail, MonitorPlay, ThumbsUp } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { CHANNELS, isChannelId, type ChannelId } from "@/domain/channels";
import { cn } from "@/lib/utils";

/** Drobne klocki interfejsu używane na wielu ekranach. */

export function Section({ title, action, className, children, ...props }: ComponentProps<"section"> & { title?: string; action?: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4 shadow-sm sm:p-6", className)} {...props}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
        {description && <div className="mt-1 text-muted-foreground">{description}</div>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-10 text-center">
      <span className="rounded-full bg-brand-soft p-3 text-link">
        <Icon aria-hidden className="size-6" />
      </span>
      <p className="font-medium">{title}</p>
      {children && <div className="flex max-w-sm flex-col items-center gap-4 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warning"; title?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl p-4 text-sm",
        tone === "warning" ? "bg-warning-soft text-warning" : "bg-brand-soft text-secondary-foreground",
      )}
    >
      {tone === "warning" && <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />}
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

export const CHANNEL_ICONS: Record<ChannelId, LucideIcon> = {
  instagram: Camera,
  facebook: ThumbsUp,
  tiktok: Clapperboard,
  email: Mail,
  poster: ImageIcon,
  screen: MonitorPlay,
};

/** Kolor pomaga szybko odróżnić kanał, ale zawsze towarzyszy mu ikona i nazwa. */
export const CHANNEL_COLORS: Record<ChannelId, string> = {
  instagram: "bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-200",
  facebook: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  tiktok: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  email: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  poster: "bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200",
  screen: "bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-200",
};

export function ChannelBadge({ channel }: { channel: string }) {
  if (!isChannelId(channel)) return null;
  const Icon = CHANNEL_ICONS[channel];
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", CHANNEL_COLORS[channel])}>
      <Icon aria-hidden className="size-3.5" />
      {CHANNELS[channel].label}
    </span>
  );
}

/** Postęp pracy modelu: co teraz robi i treść, która właśnie powstaje. */
export function JobProgress({ status, partial }: { status: string; partial?: string }) {
  return (
    <div className="space-y-3 rounded-xl bg-brand-soft p-4">
      <p role="status" className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">
        <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />
        {status}
      </p>
      {partial && <p className="text-sm whitespace-pre-wrap text-foreground">{partial}</p>}
    </div>
  );
}

/** Systemowa lista wyboru: na telefonie otwiera się wygodny natywny wybierak. */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 sm:text-sm",
        className,
      )}
      {...props}
    />
  );
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
