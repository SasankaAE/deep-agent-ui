"use client";
import clsx from "clsx";
import { AlertCircle, Check, ChevronRight, Loader2, ShieldQuestion, XCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { TimelineItem, ToolStatus } from "@/lib/agui/types";

const ICON: Record<ToolStatus, ReactNode> = {
  running: <Loader2 size={13} className="animate-spin text-accent" />,
  awaiting_approval: <ShieldQuestion size={13} className="text-warn" />,
  done: <Check size={13} className="text-ok" />,
  error: <AlertCircle size={13} className="text-bad" />,
  rejected: <XCircle size={13} className="text-bad" />,
};

export default function ToolCall({ item }: { item: Extract<TimelineItem, { kind: "tool" }> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-edge bg-panel text-sm">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        <ChevronRight size={13} className={clsx("transition-transform", open && "rotate-90")} />
        {ICON[item.status]}
        <span className="font-mono text-xs">{item.name}</span>
        <span className="ml-auto text-xs text-mute">{item.status.replace("_", " ")}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-edge p-3">
          <div>
            <div className="mb-1 text-[11px] uppercase tracking-wide text-mute">Arguments</div>
            <pre className="max-h-48 overflow-auto rounded bg-bg p-2 font-mono text-xs">{item.argsText || "—"}</pre>
          </div>
          {item.result !== null && (
            <div>
              <div className="mb-1 text-[11px] uppercase tracking-wide text-mute">Result</div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-bg p-2 font-mono text-xs">{item.result}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
