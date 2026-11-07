"use client";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SUGGESTED = ["anthropic/claude-sonnet-4.5", "openai/gpt-5", "google/gemini-2.5-pro", "deepseek/deepseek-chat"];

export default function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [hint, setHint] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api.settings.get().then((s) => {
      setModel(s.model);
      setHint(s.api_key_set ? s.api_key_hint : "");
    });
  }, []);

  async function save() {
    try {
      const s = await api.settings.put({ model, api_key: key || undefined });
      setHint(s.api_key_set ? s.api_key_hint : "");
      setKey("");
      setMsg("Saved. New runs use this model.");
    } catch (e: any) {
      setMsg(String(e?.message ?? e));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-xl border border-edge bg-panel p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">OpenRouter settings</h2>
          <button onClick={onClose} aria-label="Close" className="text-mute hover:text-ink"><X size={16} /></button>
        </div>

        <label className="block space-y-1.5 text-xs text-mute">
          API key {hint && <span className="text-ok">(saved {hint})</span>}
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={hint ? "Leave blank to keep current key" : "sk-or-..."}
            className="w-full rounded-lg bg-bg px-3 py-2 text-sm text-ink outline-none ring-1 ring-edge focus:ring-accent"
          />
        </label>

        <label className="block space-y-1.5 text-xs text-mute">
          Model
          <input
            list="or-models"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full rounded-lg bg-bg px-3 py-2 font-mono text-sm text-ink outline-none ring-1 ring-edge focus:ring-accent"
          />
          <datalist id="or-models">{SUGGESTED.map((m) => <option key={m} value={m} />)}</datalist>
        </label>

        {msg && <div className="text-xs text-mute">{msg}</div>}
        <button onClick={save} className="rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-bg">Save</button>
      </div>
    </div>
  );
}