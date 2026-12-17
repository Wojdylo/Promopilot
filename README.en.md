# PromoPilot

[Wersja polska](README.md)

An AI assistant that helps teams plan event promotion, whether in an association, a club, a community centre or a foundation. The language model runs on your own computer, with no paid services and no API keys. The interface is in Polish.

![Dashboard with upcoming events and tasks](docs/zrzuty/pulpit-komputer.png)

## The problem

Promoting a single event means a dozen or more tasks spread over several weeks: graphics, posters, posts on several channels, an email, short videos. Teams build that plan from scratch every time, and the lessons from past campaigns get lost in chat threads.

PromoPilot guides the team through the whole process:

1. You enter the name, date, place, goal and channels.
2. The agent proposes a schedule. You can edit it, and tasks are created only after you approve.
3. The agent drafts posts for each channel. You copy the final text and publish it yourself.
4. The team ticks off tasks and can add deadlines to their own calendars from an .ics file.
5. After the event you enter the results. The agent writes a report with lessons, and uses them in the next plan.

## Features

| Feature | Description |
|---|---|
| Promotion plan | Tasks with deadlines, channels and owners, editable before approval |
| Content | Instagram and Facebook posts, a short video script, an email, a designer brief, a screen slide |
| Fact check | Warns about a date, time, amount or link that is not in the event data |
| Schedule | All deadlines in one place, with calendar export |
| Chat | Answers questions about tasks and posts, and proposes changes for approval |
| Report | Code computes the results and the model only describes them; exports to PDF |
| Statistics | Agent and model usage, visible to the administrator only |
| MCP server | The same tools, available to other programs that support MCP |

| Plan awaiting approval | Chat with a proposed change |
|---|---|
| ![Proposed plan](docs/zrzuty/plan-komputer.png) | ![Chat with the agent](docs/zrzuty/czat-komputer.png) |
| **Post-event report** | **Dark mode** |
| ![Report](docs/zrzuty/raport-komputer.png) | ![Dashboard in dark mode](docs/zrzuty/pulpit-ciemny-komputer.png) |

<p>
  <img src="docs/zrzuty/pulpit-telefon.png" width="240" alt="Dashboard on a phone">
  <img src="docs/zrzuty/posty-telefon.png" width="240" alt="Post on a phone">
  <img src="docs/zrzuty/czat-telefon.png" width="240" alt="Chat on a phone">
</p>

All people and events in the screenshots are made up.

## Safety rules

- **A person decides.** The agent never changes tasks on its own. It shows a preview, and the change happens after someone clicks "Zatwierdź" (Approve).
- **Nothing is published automatically.** The app has no connection to social media.
- **Everything stays with you.** The database and the model are on your computer, and the running app does not connect to any internet service.
- **No participant data.** The app has no place for it. Emails, phone numbers, national ID numbers (PESEL) and student numbers are masked before any text reaches the model. Names cannot be detected reliably, so do not put them in descriptions.
- **Access from this computer only.** The app does not accept connections from the network.

## Requirements

- Windows 10 or 11
- [Node.js](https://nodejs.org) 22.13 or a later 22 release, or version 24
- [Ollama](https://ollama.com/download)
- A graphics card with 8 GB of memory for the 7B models, or 4 GB for the 3B model
- 16 GB of RAM
- About 15 GB of free disk space for all three models and the app

Without a suitable graphics card Ollama falls back to the processor. The app still works, but answers take much longer.

## Getting started

### 1. Ollama and models

In PowerShell:

```powershell
winget install Ollama.Ollama
```

Open a new PowerShell window and download the models:

```powershell
ollama pull qwen2.5:7b
ollama pull qwen2.5:3b
ollama pull SpeakLeash/bielik-minitron-7B-v3.0-instruct:Q4_K_M
```

| Model | Size | Purpose |
|---|---|---|
| Qwen 2.5 7B | 4.7 GB | Default |
| Bielik Minitron 7B | 4.5 GB | Polish model, for comparing text quality |
| Qwen 2.5 3B | 1.9 GB | Fallback when memory is short |

The first one is enough to start. You can switch the active model in the app's settings, and edit the list of models in [src/agent/models.ts](src/agent/models.ts).

### 2. The app

Download the code and, in the project folder, run:

```powershell
npm install
npm run build
npm start
```

Open <http://localhost:3000> and sign in as `test@test`, with no password. It is the only address the demo accepts. From then on, `npm start` is enough.

There is nothing to configure. The first run creates a `.env` settings file and a local database with three sample events.

You can look around without Ollama, but the agent will not write anything. To get canned answers instead of a model, set `FAKE_LLM="1"` in `.env`.

## Your data

Everything you enter goes into a single file on your computer: `data/promopilot.db`. The `data` folder and `.env` are excluded from the repository, so everyone who downloads the code starts with the samples only and sees only their own data.

```powershell
npm run db:clean-demo  # removes the samples and keeps your events
npm run db:seed        # adds the samples again, with current dates
```

To start over completely, stop the app, delete the `data` folder and run `npm start`.

## Backups

The database is a single file: `data/promopilot.db`. While running, the app saves one copy a day to `data/kopie` and keeps the latest 14. To restore, stop the app, delete `promopilot.db-wal` and `promopilot.db-shm` if they exist, and replace `promopilot.db` with the copy you want.

The copies are on the same disk, so move one somewhere else from time to time.

## MCP server

The server exposes the same nine tools the chat uses. Proposed changes appear on the dashboard of the person set in `MCP_MEMBER_EMAIL` and wait for approval. That person must have signed in at least once or been added in the settings.

MCP client configuration on Windows:

```json
{
  "mcpServers": {
    "promopilot": {
      "command": "cmd",
      "args": ["/c", "npm", "run", "--silent", "--prefix", "C:\\path\\to\\promopilot", "mcp"]
    }
  }
}
```

**Note:** if the MCP client uses a cloud model, the data it reads goes to that model's provider. To keep everything on your computer, connect a client that uses a local model.

## Deploying for a team

The demo runs on one computer only, and you do not need this part to try it. It is for when a whole team wants to use the app.

### Google sign-in

1. In the [Google Cloud Console](https://console.cloud.google.com), create a project and fill in the OAuth consent screen.
2. Create an OAuth client ID of the "Web application" type.
3. Add the authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-ADDRESS/api/auth/callback/google`, if you share the app with your team
4. In `.env`, put the ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and the administrator's Google address in `ADMIN_EMAIL`. Then restart the app.

While the consent screen is in testing status, Google only lets in people on its test user list. You add team members in the app, under "Ustawienia" (Settings), "Członkowie zespołu".

### Sharing over the internet

The app accepts connections only from the computer it runs on. [Tailscale Funnel](https://tailscale.com/kb/1223/funnel) shares it with your team without any router changes:

1. Install Tailscale and sign in.
2. Run `tailscale funnel --bg 3000`. The first time, Tailscale asks you to enable Funnel, then gives you an address ending in `.ts.net`.
3. Put that address in `NEXTAUTH_URL` in `.env` and restart the app. Sign-in without Google turns itself off.
4. Add the address in Google, as described above.

The address is reachable from the whole internet, but anyone without an account added by the administrator sees only the sign-in screen. The computer has to be on and awake. To stop sharing, run `tailscale funnel reset`.

## Architecture

```mermaid
flowchart LR
  Browser["Browser<br>phone or computer"]
  McpClient["MCP client"]

  subgraph Computer["Team computer"]
    Next["Next.js<br>pages, API, sign-in"]
    MCP["MCP server"]
    Domain["Domain<br>events, tasks, reports"]
    Agent["Agent<br>queue, prompts, tools"]
    DB[("SQLite")]
    Ollama["Ollama<br>Qwen or Bielik"]
  end

  Browser --> Next
  McpClient --> MCP
  Next --> Domain
  MCP --> Domain
  Domain --> Agent
  Domain --> DB
  Agent --> Ollama
```

How a change proposed in the chat is made:

```mermaid
sequenceDiagram
  actor Person
  participant App
  participant Model as Local model
  participant DB as Database
  Person->>App: Move the posters to Friday
  App->>Model: Question and list of tools
  Model->>App: Call to zmien_zadanie (change task)
  App->>DB: Save the proposal
  App->>Person: Preview: before and after
  Person->>App: Approve
  App->>DB: Update the task
```

Key decisions:

- **Enforced format.** The model returns plans, posts and reports as JSON that matches a schema. An invalid answer goes back to it with a description of the error, up to three attempts.
- **Queue.** The graphics card handles one request at a time, and people waiting see their place in line.
- **Numbers stay out of the model.** Code computes attendance, goal completion and the best channel. It also flags numbers in the report text that are not in the data.
- **Shared tools.** The chat and the MCP server use the same file, [agent-tools.ts](src/domain/agent-tools.ts).

| Folder | Contents |
|---|---|
| [src/agent](src/agent) | Talking to the model: prompts, queue, format checks |
| [src/domain](src/domain) | Business rules: events, plans, tasks, reports, tools |
| [src/app](src/app) | Pages, API and server actions |
| [src/components](src/components) | User interface |
| [src/mcp](src/mcp) | MCP server |
| [prisma](prisma) | Data model, migrations, sample data |

Stack: Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Prisma 7 with SQLite, NextAuth, Ollama, Vitest, Playwright.

## Development

```powershell
npm run db:migrate  # creates a migration after a data model change
npm run dev         # development server
npm run lint
npm run typecheck
npm test            # unit and database tests
npm run test:e2e    # browser tests in Edge, desktop and phone
```

The tests use a separate database and a fake model, so they need neither Ollama nor Google.

To change the logo, replace [public/logo.svg](public/logo.svg). Colours are in [src/app/globals.css](src/app/globals.css).

## Limitations

- Small models make language mistakes and sometimes lose track of instructions. Read every text before publishing it.
- The fact check covers dates, times, amounts and links. It will not catch an invented name or prize.
- The automated tests do not measure text quality, because they run on a fake model.
