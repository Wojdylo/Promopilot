import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { backupDatabase } from "@/lib/backup";
import { memoryFit } from "@/lib/model-status";

describe("pamięć na model", () => {
  const memory = (gpu: number | null, ram: number) => ({ gpuFreeGb: gpu, gpuTotalGb: gpu && 8, ramFreeGb: ram, ramTotalGb: 16 });
  it.each([
    ["wolna karta, mało RAM", 4.7, memory(7.8, 1.5), "gpu"],
    ["karta częściowo zajęta", 4.7, memory(4, 5), "mixed"],
    ["brak karty i mało RAM", 4.7, memory(null, 3), "low"],
    ["mały model bez karty", 1.9, memory(null, 5), "mixed"],
  ] as const)("%s", (_name, size, info, expected) => expect(memoryFit(size, false, info)).toBe(expected));
  it("załadowany model zawsze się mieści", () => expect(memoryFit(4.7, true, memory(0.5, 1))).toBe("loaded"));
});

describe("kopia bazy", () => {
  it("robi jedną kopię dziennie i zostawia 14 ostatnich", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "promopilot-"));
    try {
      for (let day = 1; day <= 16; day++) await backupDatabase(dir, `2027-01-${String(day).padStart(2, "0")}`);
      await backupDatabase(dir, "2027-01-16");
      const files = (await readdir(dir)).sort();
      expect(files).toHaveLength(14);
      expect(files[0]).toBe("promopilot-2027-01-03.db");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
