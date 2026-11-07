# Deep Agent Workspace

Workspace-style frontend for a Python Deep Agent. The backend exposes an AG-UI
stream over Server-Sent Events (SSE), and the Next.js frontend provides the
workspace UI.

```
Browser (Next.js)                          FastAPI                       Your agent
┌──────────┬───────────────┬─────────┐     ┌────────────────────┐       ┌───────────────┐
│ Threads  │ Chat+Approval │ Plan    │     │ POST /agent (SSE)  │──────▶│ AGENT_FACTORY │
│ (history)│ streaming     │ Files   │◀───▶│ agui.py: stream →  │       │ deep agent    │
│          │ tool cards    │ Tools   │     │  AG-UI events      │       │ + MCP tools   │
│          │               │ MCP     │     │ /threads  /mcp/*   │       │ + checkpointer│
└──────────┴───────────────┴─────────┘     └────────────────────┘       └───────────────┘
```

## Requirements

- Python 3.11 or newer
- Node.js 18.18 or newer and npm
- An OpenRouter API key
- An agent factory that returns your deep agent

## Run locally

### Backend (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Backend (macOS/Linux)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Create `backend/.env` from the example below and replace the placeholder
values. Do not commit this file.

```dotenv
OPENROUTER_API_KEY=your-openrouter-api-key
MODEL=nvidia/nemotron-3.5-super-vl:free
AGENT_FACTORY=your_pkg.module:build_agent
CORS_ORIGINS=http://localhost:3000
```

The agent factory may accept `tools`, `checkpointer`, and `interrupt_on`.
`checkpointer` is required for thread history and approval resumes. See
[`backend/app/agent_adapter.py`](backend/app/agent_adapter.py).

### Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The frontend uses
`http://localhost:8000` by default. To use another backend URL, set
`NEXT_PUBLIC_API_URL` before starting Next.js.

## Available commands

| Directory | Command | Purpose |
|-----------|---------|---------|
| `backend` | `uvicorn app.main:app --reload --port 8000` | Start the API |
| `frontend` | `npm run dev` | Start the development UI |
| `frontend` | `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `frontend` | `npm run build` | Create a production build |
| `frontend` | `npm run start` | Serve the production build |

## Configuration and data

- `backend/.env` contains local secrets and runtime settings.
- `backend/data/checkpoints.db` stores LangGraph checkpoints.
- `backend/data/threads.db` stores thread metadata for the sidebar.
- `backend/data/mcp_servers.json` stores MCP servers managed from the UI.
- MCP servers can use a local `command` (stdio) or a remote `url` (SSE or
  streamable HTTP). Servers marked `require_approval: true` gate their tools.
- Local databases and MCP configuration are intentionally ignored by Git.

## Features

| Feature   | Where |
|-----------|-------|
| Streaming | `agui.py` maps `astream(["messages","updates"])` to `TEXT_MESSAGE_*` and `TOOL_CALL_*`; `reducer.ts` folds them |
| Tools     | Inline `ToolCall` cards plus the Tools tab; todos/files via `STATE_SNAPSHOT` to Plan/Files tabs |
| Approval  | `interrupt_on` to `CUSTOM on_interrupt` to `ApprovalCard` (approve/edit/reject), then resume via `forwardedProps.resume.decisions`; survives page reload |
| MCP       | `data/mcp_servers.json`, managed from the MCP tab; `require_approval: true` gates every tool of that server |
| History   | SQLite checkpointer (messages, state, pending approvals) plus `threads.db` for the sidebar |

## API contract

Request: `POST /agent` with `RunAgentInput` (`threadId`, `runId`, `messages`,
`forwardedProps`).

Resume after approval:

```json
{
  "forwardedProps": {
    "resume": {
      "decisions": [
        { "type": "approve" },
        { "type": "reject", "message": "Reason" },
        { "type": "edit", "edited_action": { "name": "tool", "args": {} } }
      ]
    }
  }
}
```

Events include `RUN_STARTED`, `TEXT_MESSAGE_START/CONTENT/END`,
`TOOL_CALL_START/ARGS/END/RESULT`, `STATE_SNAPSHOT`,
`CUSTOM(on_interrupt)`, `RUN_FINISHED`, and `RUN_ERROR`.

The backend also exposes thread, settings, configuration, MCP server, and MCP
tool-call endpoints used by the frontend.
