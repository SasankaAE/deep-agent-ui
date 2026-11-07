"use client";
import { ShieldQuestion } from "lucide-react";
import { useState } from "react";
import type { Decision, Interrupt } from "@/lib/agui/types";

type Choice = "approve" | "edit" | "reject";

export default function ApprovalCard({ interrupt, onSubmit }: { interrupt: Interrupt; onSubmit: (d: Decision[]) => void }) {
  const reqs = interrupt.action_requests ?? [];
  const [choices, setChoices] = useState<Choice[]>(reqs.map(() => "approve"));
  const [edits, setEdits] = useState<string[]>(reqs.map((r) => JSON.stringify(r.args, null, 2)));
  const [reasons, setReasons] = useState<string[]>(reqs.map(() => ""));
  const [err, setErr] = useState<string | null>(null);

  const allowed = (i: number) =>
    interrupt.review_configs?.find((c) => c.action_name === reqs[i].name)?.allowed_decisions ?? ["approve", "edit", "reject"];
  const set = <T,>(arr: T[], i: number, v: T) => arr.map((x, k) => (k === i ? v : x));

  function submit() {
    try {
      const out: Decision[] = reqs.map((r, i) => {
        if (choices[i] === "approve") return { type: "approve" };
        if (choices[i] === "reject") return { type: "reject", message: reasons[i] || undefined };
        return { type: "edit", edited_action: { name: r.name, args: JSON.parse(edits[i]) } };
      });
      onSubmit(out);
    } catch {
      setErr("Edited arguments must be valid JSON.");
    }
  }

  return (
    <div className="rounded-xl border border-warn/40 bg-warn/5 p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-warn">
        <ShieldQuestion size={16} /> Approval required
      </div>
      <div className="space-y-4">
        {reqs.map((r, i) => (
          <div key={i} className="rounded-lg border border-edge bg-panel p-3">
            <div className="font-mono text-sm">{r.name}</div>
            {r.description && <div className="mt-1 text-xs text-mute">{r.description}</div>}
            {choices[i] === "edit" ? (
              <textarea
                value={edits[i]}
                onChange={(e) => setEdits(set(edits, i, e.target.value))}
                rows={Math.min(12, edits[i].split("\n").length + 1)}
                className="mt-2 w-full rounded bg-bg p-2 font-mono text-xs outline-none ring-1 ring-edge focus:ring-accent"
              />
            ) : (
              <pre className="mt-2 max-h-48 overflow-auto rounded bg-bg p-2 font-mono text-xs">{JSON.stringify(r.args, null, 2)}</pre>
            )}
            {choices[i] === "reject" && (
              <input
                value={reasons[i]}
                onChange={(e) => setReasons(set(reasons, i, e.target.value))}
                placeholder="Reason (optional, sent to the agent)"
                className="mt-2 w-full rounded bg-bg p-2 text-xs outline-none ring-1 ring-edge focus:ring-accent"
              />
            )}
            <div className="mt-2 flex gap-1.5">
              {(["approve", "edit", "reject"] as Choice[]).filter((c) => allowed(i).includes(c)).map((c) => (
                <button
                  key={c}
                  onClick={() => setChoices(set(choices, i, c))}
                  className={`rounded-md px-2.5 py-1 text-xs capitalize ${choices[i] === c ? "bg-accent text-bg" : "bg-bg text-mute hover:text-ink"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {err && <div className="mt-2 text-xs text-bad">{err}</div>}
      <button onClick={submit} className="mt-3 rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-bg hover:opacity-90">
        Submit decision{reqs.length > 1 ? "s" : ""}
      </button>
    </div>
  );
}
