# notion-flows ⚡

> Your Notion pages are your automation code.

A TypeScript CLI that turns plain-English Notion pages into executable business automations powered by Claude AI. Edit the page → behavior changes. No deployments needed.

Built for the [Notion × dev.to challenge](https://dev.to/challenges/notion-2026-03-04).

---

## How it works

1. Write business logic in plain English inside a Notion page
2. Run `notion-flows run`
3. Claude reads the page and executes it against your Notion databases using MCP tools
4. A run log is appended back to the flow page automatically

**Edit the Notion page → behavior changes. No code changes needed.**

---

## Quick start

```bash
git clone https://github.com/dinesh0666/notion-flows.git
cd notion-flows
npm install
cp .env.example .env
```

Fill in `.env`:
```env
NOTION_API_KEY=ntn_xxxx
ANTHROPIC_API_KEY=sk-ant-xxxx
```

Scaffold your Notion workspace (creates databases + example flows):
```bash
npx tsx src/cli.ts setup <your-notion-page-id>
# Copy the printed IDs into .env
```

Run your flows:
```bash
npx tsx src/cli.ts run
```

---

## Commands

| Command | Description |
|---------|-------------|
| `setup <page-id>` | Scaffold Notion workspace (databases + 3 example flows) |
| `list` | List all flows with status and preview |
| `run [name]` | Run all enabled flows (optional name filter) |
| `watch` | Poll every 60s and auto-run changed flows |

---

## Example flows

### 🔥 Follow Up Cold Leads
Finds leads not contacted in 7+ days, drafts personalized follow-ups, updates CRM fields.

### 📝 Content Idea Generator
Generates 5 content ideas for a TypeScript consulting business, adds them to the Content Pipeline, writes a full draft for the highest ROI idea.

### 📊 Weekly CEO Brief
Reads all databases and appends an executive brief (revenue snapshot, priorities, watch list, strategic recommendation).

---

## Tech stack

- **TypeScript** (ESM, strict)
- **Claude** `claude-opus-4-5` via `@anthropic-ai/sdk`
- **Notion** `@notionhq/client`
- **chalk** + **ora** for terminal UX

---

## Project structure

```
src/
├── cli.ts                    # Entry point — setup/list/run/watch
├── types/index.ts            # Flow, FlowRunResult, NotionWrite
├── runtime/notion.ts         # Notion client + 5 MCP tools
├── executor/flow-executor.ts # Agentic Claude loop (max 30 iterations)
└── utils/setup.ts            # One-command workspace scaffolder
```

---

## Getting API keys

1. **Anthropic**: [console.anthropic.com](https://console.anthropic.com) → API Keys
2. **Notion**: [notion.so/my-integrations](https://www.notion.so/my-integrations) → New integration
3. Share your Notion page with the integration (open page → `...` → Connections)
4. Get a page ID from the URL: `notion.so/My-Page-`**`abc123`** → ID is `abc123`

---

## License

MIT
