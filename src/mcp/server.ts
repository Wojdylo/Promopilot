import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config } from "dotenv";

/**
 * Serwer MCP: te same narzędzia, z których korzysta czat w aplikacji.
 * Uruchomienie: npm run --silent mcp
 *
 * Zmiany w zadaniach trafiają jako propozycje na pulpit osoby z MCP_MEMBER_EMAIL
 * (domyślnie ADMIN_EMAIL) i czekają tam na zatwierdzenie.
 */
async function main() {
  // Standardowe wyjście służy do komunikacji, dlatego nic innego nie może na nie trafić.
  config({ quiet: true });
  const { db } = await import("@/lib/db");
  const { AGENT_TOOLS, bindTools } = await import("@/domain/agent-tools");
  const { toUserMessage, UserFacingError } = await import("@/agent/errors");

  const email = (process.env.MCP_MEMBER_EMAIL || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const member = email ? await db.member.findUnique({ where: { email } }) : null;
  if (!member?.active) {
    throw new Error("Nie znaleziono członka zespołu dla MCP_MEMBER_EMAIL lub ADMIN_EMAIL. Zaloguj się najpierw tym adresem w aplikacji.");
  }

  const server = new McpServer({ name: "promopilot", version: "0.1.0" });
  const tools = bindTools({ memberId: member.id, eventId: null });
  for (const { name, description, schema } of AGENT_TOOLS) {
    const tool = tools.find((item) => item.name === name)!;
    server.registerTool(name, { description, inputSchema: schema.shape }, async (args) => {
      try {
        return { content: [{ type: "text", text: await tool.run(args) }] };
      } catch (error) {
        if (!(error instanceof UserFacingError)) console.error(error);
        return { isError: true, content: [{ type: "text", text: toUserMessage(error) }] };
      }
    });
  }
  await server.connect(new StdioServerTransport());
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
