"use client";
import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Decision } from "@/lib/agui/types";
import type { State } from "@/lib/agui/reducer";
import ApprovalCard from "./ApprovalCard";
import ToolCall from "./ToolCall";

export default function Chat(props: {
  state: State;
  onSend: (t: string) => void;
  onStop: () => void;
  onDecide: (d: Decision[]) => void;
}) {
  const { state } = props;
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [state.items, state.interrupt]);

  function submit() {
    const t = text.trim();
    if (!t || state.running || state.interrupt) return;
    setText("");
    props.onSend(t);
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-3 px-5 py-6">
          {state.items.length === 0 && (
            <div className="pt-24 text-center text-sm text-mute">Give the agent a task. Plans, files and tool calls appear in the workspace.</div>
          )}
          {state.items.map((it) =>
            it.kind === "user" ? (
              <div key={it.id} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl bg-accent/15 px-4 py-2 text-sm">
                {it.text}
              </div>
            ) : it.kind === "assistant" ? (
              <div key={it.id} className="md text-sm leading-relaxed">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{it.text + (it.streaming ? " ▍" : "")}</ReactMarkdown>
              </div>
            ) : (
              <ToolCall key={it.id} item={it} />
            ),
          )}
          {state.interrupt && <ApprovalCard key={JSON.stringify(state.interrupt)} interrupt={state.interrupt} onSubmit={props.onDecide} />}
          {state.error && <div className="rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{state.error}</div>}
          <div ref={endRef} />
        </div>
      </div>
      <div className="border-t border-edge p-4">
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-edge bg-panel p-2 focus-within:border-accent">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={Math.min(8, text.split("\n").length)}
            placeholder={state.interrupt ? "Resolve the approval request first…" : "Message the agent…"}
            disabled={!!state.interrupt}
            className="max-h-48 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-mute"
          />
          {state.running ? (
            <button onClick={props.onStop} className="rounded-lg bg-bad/20 p-2 text-bad" aria-label="Stop">
              <Square size={15} />
            </button>
          ) : (
            <button onClick={submit} disabled={!text.trim() || !!state.interrupt} className="rounded-lg bg-accent p-2 text-bg disabled:opacity-30" aria-label="Send">
              <ArrowUp size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
