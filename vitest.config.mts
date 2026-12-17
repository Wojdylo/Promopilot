import path from "node:path";
import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./tests/unit/test-db";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    globalSetup: "./tests/unit/global-setup.ts",
    env: { DATABASE_URL: TEST_DATABASE_URL, FAKE_LLM: "1" },
  },
});
