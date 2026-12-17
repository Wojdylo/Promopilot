import { mkdir, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";

const BACKUP_DIR = path.join("data", "kopie");
const KEEP = 14;
const CHECK_EVERY_MS = 60 * 60_000;

/** Raz dziennie zapisuje kompletną kopię bazy i usuwa kopie starsze niż 14 ostatnich. */
export async function backupDatabase(dir = BACKUP_DIR, today = new Date().toISOString().slice(0, 10)) {
  await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
  const name = `promopilot-${today}.db`;
  const existing = (await readdir(/*turbopackIgnore: true*/ dir)).filter((file) => /^promopilot-\d{4}-\d{2}-\d{2}\.db$/.test(file)).sort();
  if (existing.includes(name)) return;

  // Najpierw plik tymczasowy, żeby przerwana kopia nie udawała pełnej.
  const temporary = path.join(/*turbopackIgnore: true*/ dir, `${name}.tmp`);
  await rm(temporary, { force: true });
  await db.$executeRawUnsafe(`VACUUM INTO '${temporary.replaceAll("\\", "/").replaceAll("'", "''")}'`);
  await rename(temporary, path.join(/*turbopackIgnore: true*/ dir, name));

  for (const old of [...existing, name].slice(0, -KEEP)) await rm(path.join(/*turbopackIgnore: true*/ dir, old), { force: true });
}

export function scheduleBackups() {
  const run = () => backupDatabase().catch((error) => console.error("Nie udało się zrobić kopii bazy:", error));
  void run();
  setInterval(run, CHECK_EVERY_MS).unref();
}
