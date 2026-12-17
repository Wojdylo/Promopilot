import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const URL = `http://localhost:${PORT}`;

/** Testy działają na osobnej bazie i z atrapą modelu, więc nie wymagają Ollamy ani logowania Google. */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  reporter: "list",
  // Przeglądarka Edge jest w każdym Windowsie, więc nie trzeba pobierać osobnej.
  use: { baseURL: URL, channel: "msedge", locale: "pl-PL", timezoneId: "Europe/Warsaw", trace: "retain-on-failure" },
  projects: [
    { name: "komputer", use: { ...devices["Desktop Edge"], channel: "msedge" } },
    { name: "telefon", use: { ...devices["Pixel 7"], channel: "msedge" } },
  ],
  webServer: {
    command: `npx tsx tests/e2e/prepare-db.ts && npx prisma migrate deploy && npx prisma db seed && npx next build && npx next start -H 127.0.0.1 -p ${PORT}`,
    url: `${URL}/logowanie`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: "file:./data/test-e2e.db",
      NEXTAUTH_URL: URL,
      NEXTAUTH_SECRET: "tylko-do-testow",
      ADMIN_EMAIL: "test@test",
      AUTH_DEV_LOGIN: "1",
      FAKE_LLM: "1",
    },
  },
});
