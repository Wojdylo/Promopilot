import { execFile } from "node:child_process";
import { freemem, totalmem } from "node:os";
import { promisify } from "node:util";
import { ollamaUrl } from "@/agent/llm";
import { MODELS, type ModelConfig } from "@/agent/models";

export interface MemoryInfo {
  ramFreeGb: number;
  ramTotalGb: number;
  /** null, gdy komputer nie ma karty NVIDIA. */
  gpuFreeGb: number | null;
  gpuTotalGb: number | null;
}

/** `gpu` - mieści się na karcie, `mixed` - część trafi do RAM i będzie wolniej, `low` - za mało pamięci. */
export type MemoryFit = "loaded" | "gpu" | "mixed" | "low";

export interface ModelInfo extends ModelConfig {
  installed: boolean;
  loaded: boolean;
  fit: MemoryFit;
}

export interface ModelStatus {
  connected: boolean;
  version: string | null;
  memory: MemoryInfo;
  models: ModelInfo[];
}

/** Zapas na kontekst rozmowy i obliczenia, poza samym plikiem modelu. */
const OVERHEAD_GB = 1.2;
/** Tyle RAM zostawiamy systemowi i innym programom. */
const RAM_RESERVE_GB = 1;

export function memoryFit(sizeGb: number, loaded: boolean, memory: MemoryInfo): MemoryFit {
  if (loaded) return "loaded";
  const needed = sizeGb + OVERHEAD_GB;
  const gpu = memory.gpuFreeGb ?? 0;
  if (gpu >= needed) return "gpu";
  return gpu + Math.max(0, memory.ramFreeGb - RAM_RESERVE_GB) >= needed ? "mixed" : "low";
}

const run = promisify(execFile);
const BYTES_IN_GB = 1024 ** 3;
const CACHE_MS = 10_000;

async function readGpu(): Promise<Pick<MemoryInfo, "gpuFreeGb" | "gpuTotalGb">> {
  try {
    const { stdout } = await run(
      "nvidia-smi",
      ["--query-gpu=memory.free,memory.total", "--format=csv,noheader,nounits"],
      { timeout: 4000, windowsHide: true },
    );
    const [free, total] = stdout.split("\n")[0].split(",").map(Number);
    return Number.isFinite(free) ? { gpuFreeGb: free / 1024, gpuTotalGb: total / 1024 } : { gpuFreeGb: null, gpuTotalGb: null };
  } catch {
    return { gpuFreeGb: null, gpuTotalGb: null };
  }
}

async function ask<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${ollamaUrl()}${path}`, { signal: AbortSignal.timeout(3000), cache: "no-store" });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

type ModelList = { models?: { name: string }[] };

async function readStatus(): Promise<ModelStatus> {
  if (process.env.FAKE_LLM === "1") {
    const memory = { ramFreeGb: 6, ramTotalGb: 16, gpuFreeGb: 7.8, gpuTotalGb: 8 };
    return {
      connected: true,
      version: "atrapa",
      memory,
      models: MODELS.map((model) => ({ ...model, installed: true, loaded: false, fit: "gpu" as const })),
    };
  }

  const [version, tags, running, gpu] = await Promise.all([
    ask<{ version: string }>("/api/version"),
    ask<ModelList>("/api/tags"),
    ask<ModelList>("/api/ps"),
    readGpu(),
  ]);
  const memory: MemoryInfo = { ramFreeGb: freemem() / BYTES_IN_GB, ramTotalGb: totalmem() / BYTES_IN_GB, ...gpu };
  // Ollama potrafi zmienić wielkość liter w nazwie, dlatego porównujemy bez niej.
  const has = (list: ModelList | null, id: string) =>
    Boolean(list?.models?.some((model) => model.name.toLowerCase() === id.toLowerCase()));

  return {
    connected: Boolean(version),
    version: version?.version ?? null,
    memory,
    models: MODELS.map((model) => {
      const loaded = has(running, model.id);
      return { ...model, installed: has(tags, model.id), loaded, fit: memoryFit(model.sizeGb, loaded, memory) };
    }),
  };
}

const store = globalThis as typeof globalThis & { promopilotStatus?: { at: number; value: Promise<ModelStatus> } };

/** Wynik pamiętamy przez chwilę, bo o status pytają wszystkie otwarte ekrany. */
export function getModelStatus(): Promise<ModelStatus> {
  if (!store.promopilotStatus || Date.now() - store.promopilotStatus.at > CACHE_MS) {
    store.promopilotStatus = { at: Date.now(), value: readStatus() };
  }
  return store.promopilotStatus.value;
}
