import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { AGENT_TOOLS } from "@/domain/agent-tools";
import { shiftDay, toDateInput } from "@/domain/dates";
import { getPendingProposals } from "@/domain/proposals";
import { db } from "@/lib/db";

/** Uruchamia prawdziwy serwer MCP jako osobny proces i rozmawia z nim przez oficjalnego klienta. */
const client = new Client({ name: "test", version: "1.0.0" });
let memberId = "";

beforeAll(async () => {
  memberId = (await db.member.create({ data: { email: "mcp@example.com", name: "Osoba MCP" } })).id;
  // Odległy termin, bo lista pokazuje 15 ostatnich wydarzeń, a baza testowa jest wspólna.
  await db.event.create({
    data: { name: "Wydarzenie MCP", startsAt: new Date("2090-05-14T17:00:00Z"), location: "Klub", audience: "a", goal: "b", channels: ["email"] },
  });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["node_modules/tsx/dist/cli.mjs", "src/mcp/server.ts"],
      env: { ...(process.env as Record<string, string>), MCP_MEMBER_EMAIL: "mcp@example.com" },
    }),
  );
}, 60_000);
afterAll(() => client.close());

it("udostępnia te same narzędzia co czat", async () => {
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name)).toEqual(AGENT_TOOLS.map((tool) => tool.name));
});

it("odczytuje dane, a zmianę zostawia do zatwierdzenia", async () => {
  const events = await client.callTool({ name: "lista_wydarzen", arguments: {} });
  expect(JSON.stringify(events.content)).toContain("Wydarzenie MCP");

  const data = shiftDay(toDateInput(new Date()), 3);
  await client.callTool({ name: "dodaj_zadanie", arguments: { wydarzenie: "Wydarzenie MCP", tytul: "Z zewnątrz", kanal: "email", data } });
  expect(await db.task.count({ where: { title: "Z zewnątrz" } })).toBe(0);
  expect(await getPendingProposals(memberId)).toMatchObject([{ title: "Nowe zadanie: Z zewnątrz" }]);
});

it("zwraca zrozumiały błąd", async () => {
  const result = await client.callTool({ name: "lista_postow", arguments: { wydarzenie: "Nie ma takiego" } });
  expect(result.isError).toBe(true);
  expect(JSON.stringify(result.content)).toContain("Nie ma takiego");
});
