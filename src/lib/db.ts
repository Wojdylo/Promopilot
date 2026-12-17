import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

const createClient = () =>
  new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./data/promopilot.db" }) });

// W trybie deweloperskim Next przeładowuje moduły, a połączenie z bazą ma być jedno.
const store = globalThis as typeof globalThis & { promopilotDb?: ReturnType<typeof createClient> };
export const db = (store.promopilotDb ??= createClient());
