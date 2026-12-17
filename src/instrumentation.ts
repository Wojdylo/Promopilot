/** Uruchamiane raz przy starcie serwera. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.FAKE_LLM !== "1") {
    const { scheduleBackups } = await import("./lib/backup");
    scheduleBackups();
  }
}
