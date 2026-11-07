"""LangGraph/Deep Agent stream -> AG-UI events (SSE).

Events emitted: RUN_STARTED, TEXT_MESSAGE_START/CONTENT/END, TOOL_CALL_START/ARGS/END/RESULT,
STATE_SNAPSHOT (todos + files), CUSTOM(name="on_interrupt") for approvals, RUN_FINISHED, RUN_ERROR.
"""
import json
import uuid
from typing import Any, AsyncIterator

from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage
from langgraph.types import Command


def sse(event: dict) -> str:
    return f"data: {json.dumps(event, default=str)}\n\n"


def text_of(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            b.get("text", "") if isinstance(b, dict) and b.get("type") == "text" else (b if isinstance(b, str) else "")
            for b in content
        )
    return ""


def file_text(v: Any) -> str:
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        c = v.get("content", "")
        return "\n".join(c) if isinstance(c, list) else str(c)
    return str(v)


def agent_state_view(values: dict) -> dict:
    return {
        "todos": values.get("todos") or [],
        "files": {p: file_text(v) for p, v in (values.get("files") or {}).items() if v is not None},
    }


def to_timeline(messages: list) -> list[dict]:
    """Checkpointed messages -> the frontend's timeline items."""
    items: list[dict] = []
    tools: dict[str, dict] = {}
    for m in messages:
        if isinstance(m, HumanMessage):
            items.append({"kind": "user", "id": m.id or str(uuid.uuid4()), "text": text_of(m.content)})
        elif isinstance(m, AIMessage):
            if t := text_of(m.content):
                items.append({"kind": "assistant", "id": m.id or str(uuid.uuid4()), "text": t, "streaming": False})
            for tc in m.tool_calls:
                it = {"kind": "tool", "id": tc["id"], "name": tc["name"],
                      "argsText": json.dumps(tc["args"], indent=2, default=str), "status": "running", "result": None}
                tools[tc["id"]] = it
                items.append(it)
        elif isinstance(m, ToolMessage) and m.tool_call_id in tools:
            it = tools[m.tool_call_id]
            it["result"] = text_of(m.content)
            it["status"] = "error" if m.status == "error" else "done"
    return items


def pending_interrupt(snapshot: Any) -> Any:
    for intr in getattr(snapshot, "interrupts", ()) or ():
        return intr.value
    return None


async def stream_run(agent: Any, thread_id: str, run_id: str, user_text: str | None, resume: Any) -> AsyncIterator[str]:
    yield sse({"type": "RUN_STARTED", "threadId": thread_id, "runId": run_id})
    config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 150}

    state = {"todos": [], "files": {}}
    try:
        snap = await agent.aget_state(config)
        state = agent_state_view(snap.values or {})
    except Exception:
        pass
    yield sse({"type": "STATE_SNAPSHOT", "snapshot": state})

    payload: Any = (
        Command(resume=resume) if resume is not None
        else {"messages": [{"role": "user", "content": user_text or ""}]}
    )

    open_msg: str | None = None
    open_tools: list[str] = []          # tool calls with streamed args not yet ended
    by_index: dict[int, str] = {}
    started: set[str] = set()
    interrupted = False

    def close_open() -> list[str]:
        nonlocal open_msg
        out = []
        if open_msg:
            out.append(sse({"type": "TEXT_MESSAGE_END", "messageId": open_msg}))
            open_msg = None
        for tid in open_tools:
            out.append(sse({"type": "TOOL_CALL_END", "toolCallId": tid}))
        open_tools.clear()
        by_index.clear()
        return out

    try:
        async for mode, data in agent.astream(payload, config, stream_mode=["messages", "updates"]):
            if mode == "messages":
                chunk, _meta = data
                if not isinstance(chunk, AIMessageChunk):
                    continue
                if text := text_of(chunk.content):
                    if not open_msg:
                        open_msg = chunk.id or str(uuid.uuid4())
                        yield sse({"type": "TEXT_MESSAGE_START", "messageId": open_msg, "role": "assistant"})
                    yield sse({"type": "TEXT_MESSAGE_CONTENT", "messageId": open_msg, "delta": text})
                for tc in chunk.tool_call_chunks or []:
                    idx = tc.get("index") or 0
                    if tc.get("id"):
                        for ev in close_open():
                            yield ev
                        by_index[idx] = tc["id"]
                        if tc["id"] not in started:
                            started.add(tc["id"])
                            open_tools.append(tc["id"])
                            yield sse({"type": "TOOL_CALL_START", "toolCallId": tc["id"],
                                       "toolCallName": tc.get("name") or "", "parentMessageId": chunk.id})
                    tid = by_index.get(idx)
                    if tid and tc.get("args"):
                        yield sse({"type": "TOOL_CALL_ARGS", "toolCallId": tid, "delta": tc["args"]})
                continue

            # mode == "updates"
            for ev in close_open():
                yield ev
            if "__interrupt__" in data:
                for intr in data["__interrupt__"]:
                    interrupted = True
                    yield sse({"type": "CUSTOM", "name": "on_interrupt", "value": intr.value})
                continue
            for _node, update in data.items():
                if not isinstance(update, dict):
                    continue
                changed = False
                if "todos" in update and isinstance(update["todos"], list):
                    state["todos"], changed = update["todos"], True
                if isinstance(update.get("files"), dict):
                    for p, v in update["files"].items():
                        if v is None:
                            state["files"].pop(p, None)
                        else:
                            state["files"][p] = file_text(v)
                    changed = True
                if changed:
                    yield sse({"type": "STATE_SNAPSHOT", "snapshot": dict(state)})
                msgs = update.get("messages")
                if not isinstance(msgs, list):
                    continue
                for m in msgs:
                    if isinstance(m, AIMessage):  # fallback for providers that don't stream tool args
                        for tc in m.tool_calls:
                            if tc["id"] in started:
                                continue
                            started.add(tc["id"])
                            yield sse({"type": "TOOL_CALL_START", "toolCallId": tc["id"], "toolCallName": tc["name"]})
                            yield sse({"type": "TOOL_CALL_ARGS", "toolCallId": tc["id"],
                                       "delta": json.dumps(tc["args"], default=str)})
                            yield sse({"type": "TOOL_CALL_END", "toolCallId": tc["id"]})
                    elif isinstance(m, ToolMessage):
                        yield sse({"type": "TOOL_CALL_RESULT", "messageId": m.id or str(uuid.uuid4()),
                                   "toolCallId": m.tool_call_id, "content": text_of(m.content),
                                   "role": "tool", "isError": m.status == "error"})

        for ev in close_open():
            yield ev
        if not interrupted:
            try:
                v = pending_interrupt(await agent.aget_state(config))
                if v is not None:
                    yield sse({"type": "CUSTOM", "name": "on_interrupt", "value": v})
            except Exception:
                pass
        yield sse({"type": "RUN_FINISHED", "threadId": thread_id, "runId": run_id})
    except Exception as e:
        for ev in close_open():
            yield ev
        yield sse({"type": "RUN_ERROR", "message": f"{type(e).__name__}: {e}"})
