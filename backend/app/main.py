from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
from pydantic import BaseModel

from .agent_adapter import build_agent, make_model
from .agui import agent_state_view, pending_interrupt, stream_run, to_timeline
from .config import settings
from .history import ThreadStore
from .mcp_manager import McpManager
from .runtime_settings import RuntimeSettings


class RunInput(BaseModel):  # AG-UI RunAgentInput (subset we use)
    threadId: str
    runId: str | None = None
    messages: list[dict] = []
    state: Any = None
    forwardedProps: dict | None = None


def rebuild_agent(app: FastAPI) -> None:
    approval = {n: True for n in settings.approval_set | app.state.mcp.approval_tools}
    app.state.agent = build_agent(
        app.state.mcp.tools, app.state.checkpointer, approval, make_model(app.state.rt)
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.rt = RuntimeSettings(settings.data_dir / "settings.json")
    app.state.threads = ThreadStore(str(settings.data_dir / "threads.db"))
    await app.state.threads.init()
    app.state.mcp = McpManager(settings.data_dir / "mcp_servers.json")
    await app.state.mcp.refresh()
    async with AsyncSqliteSaver.from_conn_string(str(settings.data_dir / "checkpoints.db")) as cp:
        app.state.checkpointer = cp
        rebuild_agent(app)
        yield


app = FastAPI(title="Deep Agent UI backend", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_origins.split(","),
    allow_methods=["*"], allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"ok": True}


# ---- AG-UI endpoint -------------------------------------------------------
@app.post("/agent")
async def run_agent(body: RunInput):
    resume = (body.forwardedProps or {}).get("resume")
    user_text = next((m.get("content") for m in reversed(body.messages) if m.get("role") == "user"), None)
    if resume is None and not user_text:
        raise HTTPException(400, "No user message or resume payload")
    await app.state.threads.create(thread_id=body.threadId)
    await app.state.threads.touch(body.threadId, user_text)
    gen = stream_run(app.state.agent, body.threadId, body.runId or "run", user_text, resume)
    return StreamingResponse(
        gen, media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ---- Settings (OpenRouter key + model) --------------------------------------
class SettingsIn(BaseModel):
    api_key: str | None = None
    model: str | None = None


@app.get("/settings")
async def get_settings():
    return app.state.rt.public()


@app.put("/settings")
async def put_settings(body: SettingsIn):
    app.state.rt.save(body.api_key, body.model)
    rebuild_agent(app)
    return app.state.rt.public()


# ---- History ---------------------------------------------------------------
@app.get("/threads")
async def list_threads():
    return await app.state.threads.list()


@app.post("/threads")
async def create_thread():
    return await app.state.threads.create()


class Rename(BaseModel):
    title: str


@app.patch("/threads/{tid}")
async def rename_thread(tid: str, body: Rename):
    await app.state.threads.rename(tid, body.title)
    return {"ok": True}


@app.delete("/threads/{tid}")
async def delete_thread(tid: str):
    await app.state.threads.delete(tid)
    try:
        await app.state.checkpointer.adelete_thread(tid)
    except Exception:
        pass
    return {"ok": True}


@app.get("/threads/{tid}")
async def get_thread(tid: str):
    snap = await app.state.agent.aget_state({"configurable": {"thread_id": tid}})
    values = snap.values or {}
    return {
        "items": to_timeline(values.get("messages", [])),
        "state": agent_state_view(values),
        "interrupt": pending_interrupt(snap),
    }


# ---- MCP ------------------------------------------------------------------
async def _reload():
    await app.state.mcp.refresh()
    rebuild_agent(app)


@app.get("/mcp/servers")
async def mcp_servers():
    return app.state.mcp.status


@app.put("/mcp/servers/{name}")
async def mcp_upsert(name: str, spec: dict):
    try:
        app.state.mcp.upsert(name, spec)
    except ValueError as e:
        raise HTTPException(400, str(e))
    await _reload()
    return app.state.mcp.status.get(name)


@app.delete("/mcp/servers/{name}")
async def mcp_delete(name: str):
    app.state.mcp.remove(name)
    await _reload()
    return {"ok": True}


@app.post("/mcp/reload")
async def mcp_reload():
    await _reload()
    return app.state.mcp.status


@app.post("/mcp/tools/{tool_name}/call")
async def mcp_call(tool_name: str, args: dict):
    """Run an MCP tool directly. Bypasses agent approvals, so keep this backend local."""
    tool = next((t for t in app.state.mcp.tools if t.name == tool_name), None)
    if not tool:
        raise HTTPException(404, f"Unknown tool: {tool_name}")
    try:
        result = await tool.ainvoke(args)
    except Exception as e:
        raise HTTPException(400, str(e))
    return {"result": result if isinstance(result, (str, list, dict)) else str(result)}


@app.get("/config")
async def config():
    return {"approval_tools": sorted(settings.approval_set | app.state.mcp.approval_tools)}