"use client";

import { PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CHANNEL_ICONS, EmptyState, JobProgress, Section } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { CHANNELS, type ChannelId } from "@/domain/channels";
import { useJob } from "@/hooks/use-job";
import { PostCard, type PostView } from "./post-card";

export function PostsTab({ eventId, channels, posts }: { eventId: string; channels: ChannelId[]; posts: PostView[] }) {
  const router = useRouter();
  const { running, status, partial, run } = useJob();
  const [progress, setProgress] = useState("");
  const missing = channels.filter((channel) => !posts.some((post) => post.channel === channel));

  /** Posty powstają po kolei. Gdy jeden się nie uda, nie zaczynamy następnych. */
  const create = async (list: ChannelId[]) => {
    for (const [index, channel] of list.entries()) {
      setProgress(list.length > 1 ? `${index + 1} z ${list.length}. ` : "");
      const error = await run(`/api/events/${eventId}/posts`, { channel });
      router.refresh();
      if (error) {
        toast.error(error);
        return;
      }
    }
    toast.success(list.length > 1 ? "Szkice są gotowe" : "Szkic jest gotowy");
  };

  return (
    <div className="space-y-6">
      <Section
        title="Nowy szkic"
        action={missing.length > 1 && <Button disabled={running} onClick={() => create(missing)}>Przygotuj brakujące ({missing.length})</Button>}
      >
        <div className="flex flex-wrap gap-2">
          {channels.map((channel) => {
            const Icon = CHANNEL_ICONS[channel];
            return (
              <Button key={channel} variant="outline" disabled={running} onClick={() => create([channel])}>
                <Icon aria-hidden /> {CHANNELS[channel].material}
              </Button>
            );
          })}
        </div>
        {running && <div className="mt-4"><JobProgress status={`${progress}${status}`} partial={partial} /></div>}
      </Section>

      {!posts.length && !running && (
        <EmptyState icon={PenLine} title="Nie ma jeszcze szkiców">
          <p>Wybierz kanał powyżej. Najlepsze teksty powstają po zatwierdzeniu planu, bo model zna wtedy hasło i komunikaty.</p>
        </EmptyState>
      )}
      {posts.map((post) => <PostCard key={post.id} post={post} />)}
    </div>
  );
}
