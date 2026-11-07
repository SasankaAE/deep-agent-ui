"use client";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { api } from "@/lib/api";
import { streamAgent } from "@/lib/agui/client";
import { initialState, reducer } from "@/lib/agui/reducer";
import type { Decision } from "@/lib/agui/types";

export function useAgent(threadId: string | null, onRunEnd?: () => void) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    dispatch({ type: "reset" });
    if (!threadId) return;
    let live = true;
    api.threads
      .get(threadId)
      .then((d) => live && dispatch({ type: "load", items: d.items, agent: d.state, interrupt: d.interrupt }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [threadId]);

  const run = useCallback(
    async (opts: { text?: string; resume?: unknown }) => {
      if (!threadId) return;
      const ac = new AbortController();
      abortRef.current = ac;
      const body = {
        threadId,
        runId: crypto.randomUUID(),
        messages: opts.text ? [{ id: crypto.randomUUID(), role: "user", content: opts.text }] : [],
        state: {},
        tools: [],
        context: [],
        forwardedProps: opts.resume !== undefined ? { resume: opts.resume } : {},
      };
      try {
        for await (const event of streamAgent(`${api.base}/agent`, body, ac.signal)) dispatch({ type: "event", event });
      } catch (e: any) {
        if (e?.name !== "AbortError") dispatch({ type: "event", event: { type: "RUN_ERROR", message: String(e?.message ?? e) } });
      } finally {
        dispatch({ type: "stopped" });
        onRunEnd?.();
      }
    },
    [threadId, onRunEnd],
  );

  const send = useCallback((text: string) => {
    dispatch({ type: "user_message", text });
    void run({ text });
  }, [run]);

  const decide = useCallback((decisions: Decision[]) => {
    dispatch({ type: "resolve_interrupt" });
    void run({ resume: { decisions } });
  }, [run]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { state, send, decide, stop };
}
