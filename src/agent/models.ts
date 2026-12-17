/**
 * Konfiguracja lokalnych modeli. Żeby podmienić lub dodać model, wystarczy zmienić ten plik.
 * Aktywny model wybiera administrator w Ustawieniach; tutaj jest tylko wartość początkowa.
 */
export interface ModelConfig {
  /** Nazwa dokładnie taka jak w poleceniu `ollama pull`. */
  id: string;
  label: string;
  description: string;
  /** Rozmiar pliku modelu w GB (z rejestru Ollamy). */
  sizeGb: number;
}

export const MODELS: readonly ModelConfig[] = [
  {
    id: "qwen2.5:7b",
    label: "Qwen 2.5 7B",
    description: "Domyślny. Dobrze trzyma się instrukcji.",
    sizeGb: 4.7,
  },
  {
    id: "SpeakLeash/bielik-minitron-7B-v3.0-instruct:Q4_K_M",
    label: "Bielik Minitron 7B",
    description: "Polski model, do porównania jakości tekstów.",
    sizeGb: 4.5,
  },
  {
    id: "qwen2.5:3b",
    label: "Qwen 2.5 3B",
    description: "Zapasowy, gdy brakuje pamięci. Szybszy, ale pisze słabiej.",
    sizeGb: 1.9,
  },
];

export const DEFAULT_MODEL = "qwen2.5:7b";
export const FALLBACK_MODEL = "qwen2.5:3b";

/** Okno kontekstu. Większe zużywa więcej pamięci karty graficznej. */
export const CONTEXT_TOKENS = 8192;

/** Jak długo model zostaje w pamięci po ostatnim użyciu. */
export const KEEP_ALIVE = "10m";

/** Ile razy prosimy model o odpowiedź, gdy format jest błędny. */
export const MAX_ATTEMPTS = 3;

/** Limit czasu jednej próby. */
export const ATTEMPT_TIMEOUT_MS = 5 * 60_000;

export const findModel = (id: string) => MODELS.find((model) => model.id === id);
export const modelLabel = (id: string) => findModel(id)?.label ?? id;
