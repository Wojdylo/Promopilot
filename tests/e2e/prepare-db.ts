import { rmSync } from "node:fs";

/** Każde uruchomienie testów zaczyna od pustej bazy testowej. */
for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(`data/test-e2e.db${suffix}`, { force: true });
