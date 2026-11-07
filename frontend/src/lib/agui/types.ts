export type AgUiEvent = { type: string; [k: string]: any };

export type ToolStatus = "running" | "awaiting_approval" | "done" | "error" | "rejected";

export type TimelineItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string; streaming: boolean }
  | { kind: "tool"; id: string; name: string; argsText: string; status: ToolStatus; result: string | null };

export type Todo = { content: string; status: "pending" | "in_progress" | "completed" };
export type AgentState = { todos: Todo[]; files: Record<string, string> };

export type ActionRequest = { name: string; args: Record<string, unknown>; description?: string };
export type Interrupt = {
  action_requests: ActionRequest[];
  review_configs?: { action_name: string; allowed_decisions: string[] }[];
};

export type Decision =
  | { type: "approve" }
  | { type: "reject"; message?: string }
  | { type: "edit"; edited_action: { name: string; args: Record<string, unknown> } };

export type McpServer = {
  state: "connected" | "error" | "disabled";
  error?: string;
  tools: { name: string; description: string }[];
  spec: Record<string, any>;
};

export type ThreadMeta = { id: string; title: string; created_at: number; updated_at: number };
