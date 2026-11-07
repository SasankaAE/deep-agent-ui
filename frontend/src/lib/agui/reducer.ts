import type { AgUiEvent, AgentState, Interrupt, TimelineItem } from "./types";

export type State = {
  items: TimelineItem[];
  agent: AgentState;
  interrupt: Interrupt | null;
  running: boolean;
  error: string | null;
};

export const initialState: State = {
  items: [],
  agent: { todos: [], files: {} },
  interrupt: null,
  running: false,
  error: null,
};

export type Action =
  | { type: "event"; event: AgUiEvent }
  | { type: "user_message"; text: string }
  | { type: "load"; items: TimelineItem[]; agent: AgentState; interrupt: Interrupt | null }
  | { type: "resolve_interrupt" }
  | { type: "stopped" }
  | { type: "reset" };

const patchTool = (items: TimelineItem[], id: string, fn: (t: Extract<TimelineItem, { kind: "tool" }>) => TimelineItem) =>
  items.map((it) => (it.kind === "tool" && it.id === id ? fn(it) : it));

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "reset":
      return initialState;
    case "load":
      return { ...initialState, items: a.items, agent: a.agent, interrupt: a.interrupt,
        // pending tool calls in a paused thread are the ones awaiting approval
        ...(a.interrupt ? { items: a.items.map((i) => (i.kind === "tool" && i.status === "running" ? { ...i, status: "awaiting_approval" as const } : i)) } : {}) };
    case "user_message":
      return { ...s, error: null, items: [...s.items, { kind: "user", id: crypto.randomUUID(), text: a.text }] };
    case "resolve_interrupt":
      return {
        ...s,
        interrupt: null,
        items: s.items.map((i) => (i.kind === "tool" && i.status === "awaiting_approval" ? { ...i, status: "running" as const } : i)),
      };
    case "stopped":
      return { ...s, running: false };
    case "event":
      return onEvent(s, a.event);
  }
}

function onEvent(s: State, e: AgUiEvent): State {
  switch (e.type) {
    case "RUN_STARTED":
      return { ...s, running: true, error: null };
    case "RUN_FINISHED":
      return { ...s, running: false };
    case "RUN_ERROR":
      return { ...s, running: false, error: e.message ?? "Run failed" };
    case "TEXT_MESSAGE_START":
      return { ...s, items: [...s.items, { kind: "assistant", id: e.messageId, text: "", streaming: true }] };
    case "TEXT_MESSAGE_CONTENT":
      return { ...s, items: s.items.map((i) => (i.kind === "assistant" && i.id === e.messageId ? { ...i, text: i.text + e.delta } : i)) };
    case "TEXT_MESSAGE_END":
      return { ...s, items: s.items.map((i) => (i.kind === "assistant" && i.id === e.messageId ? { ...i, streaming: false } : i)) };
    case "TOOL_CALL_START":
      if (s.items.some((i) => i.kind === "tool" && i.id === e.toolCallId)) return s;
      return { ...s, items: [...s.items, { kind: "tool", id: e.toolCallId, name: e.toolCallName, argsText: "", status: "running", result: null }] };
    case "TOOL_CALL_ARGS":
      return { ...s, items: patchTool(s.items, e.toolCallId, (t) => ({ ...t, argsText: t.argsText + e.delta })) };
    case "TOOL_CALL_RESULT": {
      const rejected = typeof e.content === "string" && /reject/i.test(e.content.slice(0, 60));
      return { ...s, items: patchTool(s.items, e.toolCallId, (t) => ({ ...t, result: e.content, status: e.isError ? "error" : rejected ? "rejected" : "done" })) };
    }
    case "STATE_SNAPSHOT":
      return { ...s, agent: { todos: e.snapshot?.todos ?? [], files: e.snapshot?.files ?? {} } };
    case "CUSTOM":
      if (e.name === "on_interrupt")
        return {
          ...s,
          interrupt: e.value as Interrupt,
          items: s.items.map((i) => (i.kind === "tool" && i.status === "running" ? { ...i, status: "awaiting_approval" as const } : i)),
        };
      return s;
    default:
      return s;
  }
}
