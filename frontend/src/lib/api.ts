import type {
  AgentState,
  Interrupt,
  McpServer,
  ThreadMeta,
  TimelineItem,
} from "./agui/types";

declare const process: { env: { NEXT_PUBLIC_API_URL?: string } };

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Settings = { model: string; api_key_set: boolean; api_key_hint: string };

async function j<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `${path} failed (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`,
    );
  }
  return res.json();
}

export const api = {
  base: BASE,
  threads: {
    list: () => j<ThreadMeta[]>("/threads"),
    create: () => j<ThreadMeta>("/threads", { method: "POST" }),
    remove: (id: string) => j(`/threads/${id}`, { method: "DELETE" }),
    rename: (id: string, title: string) =>
      j(`/threads/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
    get: (id: string) =>
      j<{
        items: TimelineItem[];
        state: AgentState;
        interrupt: Interrupt | null;
      }>(`/threads/${id}`),
  },
  mcp: {
    list: () => j<Record<string, McpServer>>("/mcp/servers"),
    upsert: (name: string, spec: object) =>
      j(`/mcp/servers/${encodeURIComponent(name)}`, {
        method: "PUT",
        body: JSON.stringify(spec),
      }),
    remove: (name: string) =>
      j(`/mcp/servers/${encodeURIComponent(name)}`, { method: "DELETE" }),
    reload: () =>
      j<Record<string, McpServer>>("/mcp/reload", { method: "POST" }),
  },
  settings: {
    get: () => j<Settings>("/settings"),
    put: (b: { api_key?: string; model?: string }) =>
      j<Settings>("/settings", { method: "PUT", body: JSON.stringify(b) }),
  },
  call: (tool: string, args: object) =>
    j<{ result: unknown }>(`/mcp/tools/${encodeURIComponent(tool)}/call`, {
      method: "POST",
      body: JSON.stringify(args),
    }),
  config: () => j<{ approval_tools: string[] }>("/config"),
};
