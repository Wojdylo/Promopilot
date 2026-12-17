import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Notice, PageHeader, Section } from "@/components/common/ui-blocks";
import { formatNumber } from "@/domain/report-metrics";
import { getStats, percent, type ModelStats } from "@/domain/stats";
import { plural } from "@/lib/plural";
import { requirePageMember } from "@/lib/session";

export const metadata: Metadata = { title: "Statystyki" };

/** Poniżej tylu zatwierdzonych postów odsetek łatwo wprowadza w błąd. */
const ENOUGH_POSTS = 10;

const hours = (minutes: number) => `${(minutes / 60).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} h`;

export default async function StatsPage() {
  const member = await requirePageMember();
  if (member.role !== "ADMIN") redirect("/");
  const stats = await getStats();
  const unchanged = percent(stats.unchangedPosts, stats.approvedPosts);

  const tiles = [
    { label: "Aktywni użytkownicy", value: formatNumber(stats.activeMembers), note: `ostatnie 30 dni, na liście: ${stats.members}` },
    { label: "Wydarzenia", value: formatNumber(stats.events), note: "dodane w aplikacji" },
    { label: "Wygenerowane posty", value: formatNumber(stats.generatedPosts), note: `zatwierdzone: ${formatNumber(stats.approvedPosts)}` },
    { label: "Zatwierdzone bez zmian", value: unchanged === null ? "brak danych" : `${unchanged}%`, note: `${stats.unchangedPosts} z ${stats.approvedPosts} zatwierdzonych` },
    {
      label: "Zaoszczędzony czas",
      value: stats.surveys ? hours(stats.savedMinutes) : "brak danych",
      note: stats.surveys ? `według ${plural(stats.surveys, "ankiety", "ankiet", "ankiet")} po wydarzeniu` : "uzupełnij ankietę w raporcie",
    },
  ];

  return (
    <>
      <PageHeader title="Statystyki wdrożenia" description="Dane przykładowe nie są tu wliczane." />
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {tiles.map(({ label, value, note }) => (
            <div key={label} className="flex flex-col rounded-2xl border bg-card p-4 shadow-sm last:col-span-2 lg:last:col-span-1">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold">{value}</dd>
              <dd className="mt-1 text-sm text-muted-foreground">{note}</dd>
            </div>
          ))}
        </dl>

        <Section title="Porównanie modeli">
          <ModelTable models={stats.models} />
          <p className="mt-4 max-w-prose text-sm text-muted-foreground">
            Post liczy się modelowi, który napisał jego ostatnią wersję. „Bez zmian” oznacza, że nikt nie poprawiał treści ręcznie przed zatwierdzeniem.
          </p>
          {stats.approvedPosts < ENOUGH_POSTS && (
            <div className="mt-4"><Notice>Zatwierdzonych postów jest jeszcze mało, więc traktuj to porównanie jako wstępne.</Notice></div>
          )}
        </Section>
      </div>
    </>
  );
}

function ModelTable({ models }: { models: ModelStats[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela porównania modeli">
      <table className="w-full min-w-[40rem] text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground [&>th]:py-2 [&>th]:pr-4 [&>th]:font-medium">
            <th scope="col">Model</th>
            <th scope="col" className="text-right">Posty</th>
            <th scope="col" className="text-right">Zatwierdzone</th>
            <th scope="col" className="pl-8">Bez zmian</th>
            <th scope="col" className="text-right">Średni czas</th>
            <th scope="col" className="text-right">Błędy</th>
          </tr>
        </thead>
        <tbody>
          {models.map((model) => {
            const share = percent(model.unchanged, model.approved);
            return (
              <tr key={model.id} className="border-b last:border-0 [&>td]:py-3 [&>td]:pr-4">
                <th scope="row" className="py-3 pr-4 text-left font-medium">{model.label}</th>
                <td className="text-right tabular-nums">{model.posts}</td>
                <td className="text-right tabular-nums">{model.approved}</td>
                <td className="pl-8">
                  {share === null ? (
                    <span className="text-muted-foreground">brak danych</span>
                  ) : (
                    <span className="flex items-center gap-3">
                      <span aria-hidden className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-brand dark:bg-link" style={{ width: `${share}%` }} />
                      </span>
                      <span className="tabular-nums">{share}%</span>
                    </span>
                  )}
                </td>
                <td className="text-right tabular-nums">{model.avgSeconds === null ? "–" : `${model.avgSeconds.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} s`}</td>
                <td className="text-right tabular-nums">{model.failures}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
