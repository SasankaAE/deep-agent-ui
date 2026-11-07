"use client";
import clsx from "clsx";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import type { ThreadMeta } from "@/lib/agui/types";

export default function Sidebar(props: {
  threads: ThreadMeta[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-edge bg-panel">
      <div className="p-3">
        <button
          onClick={props.onNew}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-edge bg-bg px-3 py-2 text-sm hover:border-accent"
        >
          <Plus size={14} /> New thread
        </button>
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {props.threads.map((t) => (
          <div
            key={t.id}
            onClick={() => props.onSelect(t.id)}
            className={clsx(
              "group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm",
              t.id === props.activeId ? "bg-bg text-ink" : "text-mute hover:bg-bg/60",
            )}
          >
            <MessageSquare size={13} className="shrink-0" />
            <span className="flex-1 truncate">{t.title}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                props.onDelete(t.id);
              }}
              className="hidden text-mute hover:text-bad group-hover:block"
              aria-label="Delete thread"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}
