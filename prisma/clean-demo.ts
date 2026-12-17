import "dotenv/config";
import { db } from "@/lib/db";

/** Usuwa dane przykładowe. Prawdziwe wydarzenia i osoby zostają nietknięte. */
export async function cleanDemo() {
  const events = await db.event.deleteMany({ where: { isDemo: true } });
  const members = await db.member.deleteMany({ where: { isDemo: true } });
  return { events: events.count, members: members.count };
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("prisma/clean-demo.ts")) {
  cleanDemo()
    .then(({ events, members }) => console.log(`Usunięto przykładowe wydarzenia: ${events}, osoby: ${members}.`))
    .finally(() => db.$disconnect());
}
