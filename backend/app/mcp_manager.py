"""MCP server registry. Config file format (data/mcp_servers.json):

{"servers": {
  "fs":  {"command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "."], "require_approval": true},
  "web": {"url": "http://localhost:9000/mcp"}
}}

"transport" is optional; it is inferred from `command` (stdio) or `url` (streamable_http / sse).
"""
import json
import sys
from pathlib import Path
from typing import Any

from langchain_mcp_adapters.client import MultiServerMCPClient

UI_KEYS = {"require_approval", "enabled"}

ALIASES = {
    "stdio": "stdio",
    "sse": "sse",
    "websocket": "websocket",
    "http": "streamable_http",
    "streamable-http": "streamable_http",
    "streamable_http": "streamable_http",
}


def normalize(spec: dict) -> dict:
    conn = {k: v for k, v in spec.items() if k not in UI_KEYS}
    t = conn.pop("type", None) or conn.get("transport")

    if "command" in conn:                      # command always means a local stdio server
        t = "stdio"
    elif "url" in conn:
        if not t or t == "stdio":
            t = "sse" if str(conn["url"]).rstrip("/").endswith("/sse") else "streamable_http"
    else:
        raise ValueError("Server needs either 'command' (stdio) or 'url' (http/sse)")

    conn["transport"] = ALIASES.get(t, t)
    if conn["transport"] == "stdio" and sys.platform == "win32" and conn["command"] in ("npx", "npm", "pnpm", "yarn"):
        conn["command"] += ".cmd"              # Windows can't spawn a bare npx
    return conn


class McpManager:
    def __init__(self, path: Path):
        self.path = path
        self.tools: list[Any] = []
        self.status: dict[str, dict] = {}
        self.approval_tools: set[str] = set()

    def config(self) -> dict[str, dict]:
        if not self.path.exists():
            return {}
        try:
            return json.loads(self.path.read_text()).get("servers", {})
        except json.JSONDecodeError:
            return {}

    def _save(self, servers: dict[str, dict]) -> None:
        self.path.write_text(json.dumps({"servers": servers}, indent=2))

    def _put(self, name: str, spec: dict) -> None:
        normalize(spec)  # reject invalid entries at save time (raises ValueError)
        servers = self.config()
        servers[name] = spec
        self._save(servers)

    def upsert(self, name: str, spec: dict) -> None:
        if "mcpServers" in spec:  # pasted Claude Desktop / Cursor config
            for n, s in spec["mcpServers"].items():
                self._put(n, s)
            return
        self._put(name, spec)

    def remove(self, name: str) -> None:
        servers = self.config()
        servers.pop(name, None)
        self._save(servers)

    async def refresh(self) -> None:
        self.tools, self.status, self.approval_tools = [], {}, set()
        for name, spec in self.config().items():
            if spec.get("enabled", True) is False:
                self.status[name] = {"state": "disabled", "tools": [], "spec": spec}
                continue
            try:
                conn = normalize(spec)
                tools = await MultiServerMCPClient({name: conn}).get_tools()
            except Exception as e:  # keep one bad server from taking down the rest
                self.status[name] = {"state": "error", "error": str(e), "tools": [], "spec": spec}
                continue
            self.tools.extend(tools)
            if spec.get("require_approval", False):
                self.approval_tools.update(t.name for t in tools)
            self.status[name] = {
                "state": "connected",
                "spec": spec,
                "tools": [{"name": t.name, "description": (t.description or "")[:300]} for t in tools],
            }