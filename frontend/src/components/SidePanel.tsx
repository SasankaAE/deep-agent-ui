"use client";
import clsx from "clsx";
import { Circle, CircleCheck, CircleDot, FileText, ListChecks, Plug, Wrench } from "lucide-react";
import { useState } from "react";
import type { AgentState, TimelineItem } from "@/lib/agui/types";
import McpPanel from "./McpPanel";

type Tab = "plan" | "files" | "tools" | "mcp";
const TABS: { id: Tab; label: string; icon: typeof Plug }[] = [
  { id: "plan", label: "Plan", icon: ListChecks },
  { id: "files", label: "Files", icon: FileText },
  { id: "tools", label: "Tools", icon: Wrench },
  { id: "mcp", label: "MCP", icon: Plug },
];

export default function SidePanel({ agent, items }: { agent: AgentState; items: TimelineItem[] }) {
  const [tab, setTab] = useState<Tab>("plan");
  const [file, setFile] = useState<string | null>(null);
  const paths = Object.keys(agent.files).sort();
  const open = file && agent.files[file] !== undefined ? file : paths[0];
  const tools = items.filter((i): i is Extract<TimelineItem, { kind: "tool" }> => i.kind === "tool");

  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-l border-edge bg-panel">
      <div className="flex border-b border-edge">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={clsx(
              "flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs",
              tab === id ? "border-b-2 border-accent text-ink" : "text-mute hover:text-ink",
            )}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "plan" && (
          <ul className="space-y-1.5 p-3 text-sm">
            {agent.todos.length === 0 && <li className="text-mute">No plan yet.</li>}
            {agent.todos.map((t, i) => (
              <li key={i} className="flex items-start gap-2">
                {t.status === "completed" ? (
                  <CircleCheck size={15} className="mt-0.5 shrink-0 text-ok" />
                ) : t.status === "in_progress" ? (
                  <CircleDot size={15} className="mt-0.5 shrink-0 text-accent" />
                ) : (
                  <Circle size={15} className="mt-0.5 shrink-0 text-mute" />
                )}
                <span className={t.status === "completed" ? "text-mute line-through" : ""}>{t.content}</span>
              </li>
            ))}
          </ul>
        )}
        {tab === "files" && (
          <div className="flex h-full flex-col">
            {paths.length === 0 ? (
              <div className="p-3 text-sm text-mute">The agent hasn't written any files.</div>
            ) : (
              <>
                <div className="flex flex-wrap gap-1 border-b border-edge p-2">
                  {paths.map((p) => (
                    <button
                      key={p}
                      onClick={() => setFile(p)}
                      className={clsx("rounded px-2 py-0.5 font-mono text-[11px]", p === open ? "bg-accent text-bg" : "bg-bg text-mute hover:text-ink")}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <pre className="flex-1 overflow-auto whitespace-pre-wrap p-3 font-mono text-xs">{open ? agent.files[open] : ""}</pre>
              </>
            )}
          </div>
        )}
        {tab === "tools" && (
          <ul className="divide-y divide-edge text-xs">
            {tools.length === 0 && <li className="p-3 text-sm text-mute">No tool calls yet.</li>}
            {[...tools].reverse().map((t) => (
              <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                <span className="font-mono">{t.name}</span>
                <span
                  className={clsx(
                    "ml-auto",
                    t.status === "done" ? "text-ok" : t.status === "error" || t.status === "rejected" ? "text-bad" : t.status === "awaiting_approval" ? "text-warn" : "text-accent",
                  )}
                >
                  {t.status.replace("_", " ")}
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab === "mcp" && <McpPanel />}
      </div>
    </aside>
  );
}
