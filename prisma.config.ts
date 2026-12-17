import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Wartość zapasowa jest potrzebna przy „npm install”, zanim powstanie plik .env.
  datasource: { url: process.env.DATABASE_URL ?? "file:./data/promopilot.db" },
});
