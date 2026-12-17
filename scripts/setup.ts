import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { config } from "dotenv";

/**
 * Przygotowuje aplikację przed budowaniem i startem. Można uruchamiać wielokrotnie.
 * 1. Tworzy plik .env z losowym kluczem, jeśli go nie ma.
 * 2. Zakłada lokalną bazę i nakłada migracje.
 * 3. Do zupełnie nowej bazy dodaje przykładowe wydarzenia.
 */
async function main() {
  if (!existsSync(".env")) {
    const secret = randomBytes(32).toString("base64");
    writeFileSync(".env", readFileSync(".env.example", "utf8").replace('NEXTAUTH_SECRET=""', `NEXTAUTH_SECRET="${secret}"`));
    console.log("Utworzono plik .env z ustawieniami.");
  }
  config({ quiet: true });

  mkdirSync("data", { recursive: true });
  execSync("npx prisma migrate deploy", { stdio: "pipe" });

  const { db } = await import("@/lib/db");
  const { getSettings } = await import("@/domain/settings");
  // Wiersz ustawień powstaje raz i nikt go nie usuwa, więc skasowane przykłady nie wrócą same.
  const isNew = (await db.settings.count()) === 0;
  if (isNew) {
    execSync("npx prisma db seed", { stdio: "pipe" });
    await getSettings();
    console.log("Utworzono lokalną bazę z trzema przykładowymi wydarzeniami.");
  }
  await db.$disconnect();
}

main().catch((error) => {
  console.error("Nie udało się przygotować aplikacji:", error);
  process.exit(1);
});
