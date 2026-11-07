"use client";
import { useCallback, useEffect, useState } from "react";
import { useAgent } from "@/hooks/useAgent";
import { api } from "@/lib/api";
import type { ThreadMeta } from "@/lib/agui/types";
import Chat from "./Chat";
import SidePanel from "./SidePanel";
import Sidebar from "./Sidebar";

export default function Workspace() {
  const [threads, setThreads] = useState<ThreadMeta[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setThreads(await api.threads.list());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  const newThread = useCallback(async () => {
    const t = await api.threads.create();
    await refresh();
    setActiveId(t.id);
  }, [refresh]);

  useEffect(() => {
    (async () => {
      try {
        const list = await api.threads.list();
        setThreads(list);
        if (list[0]) setActiveId(list[0].id);
        else await newThread();
      } catch {
        setOffline(true);
      }
    })();
  }, [newThread]);

  const { state, send, decide, stop } = useAgent(activeId, refresh);

  async function remove(id: string) {
    await api.threads.remove(id);
    const list = await api.threads.list();
    setThreads(list);
    if (id === activeId) {
      if (list[0]) setActiveId(list[0].id);
      else await newThread();
    }
  }

  return (
    <div className="flex h-screen flex-col">
      {offline && (
        <div className="bg-bad/15 px-4 py-1.5 text-center text-xs text-bad">
          Can't reach the agent backend at {api.base}. Start it with <code>uvicorn app.main:app --port 8000</code>.
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <Sidebar
          threads={threads}
          activeId={activeId}
          onSelect={setActiveId}
          onNew={newThread}
          onDelete={remove}
        />
        <Chat state={state} onSend={send} onStop={stop} onDecide={decide} />
        <SidePanel agent={state.agent} items={state.items} />
      </div>
    </div>
  );
}