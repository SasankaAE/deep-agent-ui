"use client";
import { Plug, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { McpServer } from "@/lib/agui/types";

const TEMPLATE = `{
  "command": "npx",
  "args": ["-y", "@modelcontextprotocol/server-filesystem", "."],
  "require_approval": true
}`;

export default function McpPanel() {
  const [servers, setServers] = useState<Record<string, McpServer>>({});
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [spec, setSpec] = useState(TEMPLATE);
  const [err, setErr] = useState<string | null>(null);

  const [run, setRun] = useState<string | null>(null);
  const [args, setArgs] = useState("{}");
  const [out, setOut] = useState<string | null>(null);

  async function exec() {
    if (!run) return;
    setOut("Running…");
    try {
      const r = await api.mcp.call(run, JSON.parse(args));
      setOut(typeof r.result === "string" ? r.result : JSON.stringify(r.result, null, 2));
    } catch (e: any) {
      setOut(String(e?.message ?? e));
    }
  }

  const load = useCallback(() => api.mcp.list().then(setServers).catch(() => {}), []);
  useEffect(() => {
    void load();
  }, [load]);

  async function wrap(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-mute">MCP servers</span>
        <button onClick={() => wrap(api.mcp.reload)} disabled={busy} className="text-mute hover:text-ink" aria-label="Reload">
          <RefreshCw size={13} className={busy ? "animate-spin" : ""} />
        </button>
      </div>

      {Object.entries(servers).map(([n, s]) => (
        <div key={n} className="rounded-lg border border-edge bg-panel p-2.5">
          <div className="flex items-center gap-2">
            <Plug
              size={13}
              className={s.state === "connected" ? "text-ok" : s.state === "error" ? "text-bad" : "text-mute"}
            />
            <span className="font-medium">{n}</span>
            {s.spec?.require_approval && <ShieldCheck size={13} className="text-warn" aria-label="Requires approval" />}
            <button onClick={() => wrap(() => api.mcp.remove(n))} className="ml-auto text-mute hover:text-bad" aria-label="Remove">
              <Trash2 size={13} />
            </button>
          </div>
          {s.error && <div className="mt-1 break-words text-xs text-bad">{s.error}</div>}
          <div className="mt-1.5 flex flex-wrap gap-1">
            {s.tools.map((t) => (
              <button
                key={t.name}
                title={t.description}
                onClick={() => {
                  setRun(t.name);
                  setOut(null);
                }}
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                  run === t.name ? "bg-accent text-bg" : "bg-bg text-mute hover:text-ink"
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      ))}

      {run && (
        <div className="space-y-2 rounded-lg border border-edge p-2.5">
          <div className="font-mono text-xs">{run}</div>
          <textarea
            value={args}
            onChange={(e) => setArgs(e.target.value)}
            rows={4}
            className="w-full rounded bg-bg p-2 font-mono text-[11px] outline-none ring-1 ring-edge focus:ring-accent"
          />
          <button onClick={exec} className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-bg">
            Run
          </button>
          {out && (
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-bg p-2 font-mono text-[11px]">{out}</pre>
          )}
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-dashed border-edge p-2.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="server name"
          className="w-full rounded bg-bg px-2 py-1.5 text-xs outline-none ring-1 ring-edge focus:ring-accent"
        />
        <textarea
          value={spec}
          onChange={(e) => setSpec(e.target.value)}
          rows={7}
          className="w-full rounded bg-bg p-2 font-mono text-[11px] outline-none ring-1 ring-edge focus:ring-accent"
        />
        <button
          disabled={busy || !name.trim()}
          onClick={() => wrap(async () => api.mcp.upsert(name.trim(), JSON.parse(spec)))}
          className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-bg disabled:opacity-40"
        >
          Add / update
        </button>
        {err && <div className="text-xs text-bad">{err}</div>}
      </div>
    </div>
  );
}