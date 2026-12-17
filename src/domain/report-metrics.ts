import { CHANNELS } from "./channels";
import type { ChannelResult } from "./schemas";

/** Liczby do raportu liczy kod, nie model, więc zawsze się zgadzają. */
export interface ReportMetrics {
  attendance: number;
  target: number | null;
  /** Wykonanie celu w procentach; null, gdy wydarzenie nie miało celu liczbowego. */
  goalPercent: number | null;
  /** Według czego układamy kanały. Reakcje mówią więcej niż sam zasięg. */
  rankedBy: "engagement" | "reach" | null;
  best: ChannelResult | null;
  worst: ChannelResult | null;
}

const formatter = new Intl.NumberFormat("pl-PL", { useGrouping: "always" });
/** Zwykła spacja zamiast twardej, żeby liczby dało się porównywać w tekście. */
export const formatNumber = (value: number) => formatter.format(value).replace(/\s/g, " ");

export function reportMetrics(attendance: number, target: number | null, results: ChannelResult[]): ReportMetrics {
  // Porównujemy tylko kanały zmierzone tą samą miarą.
  const measured = (key: "engagement" | "reach") => results.filter((item) => item[key] !== null);
  const rankedBy = measured("engagement").length ? "engagement" : measured("reach").length ? "reach" : null;
  const ranking = rankedBy ? measured(rankedBy).sort((a, b) => b[rankedBy]! - a[rankedBy]!) : [];
  return {
    attendance,
    target,
    goalPercent: target ? Math.round((attendance / target) * 100) : null,
    rankedBy,
    best: ranking.length > 1 ? ranking[0] : null,
    worst: ranking.length > 1 ? ranking[ranking.length - 1] : null,
  };
}

export const RANKED_BY_LABELS = { engagement: "liczby reakcji", reach: "zasięgu" } as const;

/** Wyniki zapisane zdaniami: dla modelu i do pliku PDF. */
export function metricFacts(metrics: ReportMetrics, results: ChannelResult[]): string[] {
  const facts = [`Frekwencja: ${formatNumber(metrics.attendance)} osób`];
  if (metrics.target) {
    facts.push(`Cel: ${formatNumber(metrics.target)} osób, wykonanie celu: ${metrics.goalPercent}%`);
  }
  for (const { channel, reach, engagement } of results) {
    const parts = [
      reach !== null && `zasięg ${formatNumber(reach)}`,
      engagement !== null && `reakcje ${formatNumber(engagement)}`,
    ].filter(Boolean);
    if (parts.length) facts.push(`${CHANNELS[channel].label}: ${parts.join(", ")}`);
  }
  if (metrics.rankedBy && metrics.best && metrics.worst) {
    const by = RANKED_BY_LABELS[metrics.rankedBy];
    facts.push(`Najlepszy kanał według ${by}: ${CHANNELS[metrics.best.channel].label}`);
    facts.push(`Najsłabszy kanał według ${by}: ${CHANNELS[metrics.worst.channel].label}`);
  }
  return facts;
}

/** Liczby z tekstu, których nie ma w wynikach. Pomaga wyłapać zmyślone statystyki. */
export function unknownNumbers(text: string, sources: string[]): string[] {
  const read = (value: string) => value.replace(/(?<=\d)\s(?=\d{3}(?!\d))/g, "").match(/\d+(?:[.,]\d+)?/g) ?? [];
  const known = new Set(sources.flatMap(read));
  return [...new Set(read(text))].filter((value) => !known.has(value));
}
