import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { TEST_DATABASE_URL, TEST_DB_FILE } from "./test-db";

/** Zakłada czystą bazę testową z prawdziwych migracji. Baza aplikacji pozostaje nietknięta. */
export default function setup() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(TEST_DB_FILE + suffix, { force: true });
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL }, stdio: "pipe" });
}
