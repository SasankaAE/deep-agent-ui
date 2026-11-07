import json
import os
from pathlib import Path

from .config import settings


class RuntimeSettings:
    def __init__(self, path: Path):
        self.path = path
        d = json.loads(path.read_text()) if path.exists() else {}
        self.api_key = d.get("api_key") or settings.openrouter_api_key
        self.model = d.get("model") or settings.model

    def save(self, api_key: str | None, model: str | None) -> None:
        if api_key:
            self.api_key = api_key.strip()
        if model:
            self.model = model.strip()
        self.path.write_text(json.dumps({"api_key": self.api_key, "model": self.model}))
        try:
            os.chmod(self.path, 0o600)  # no-op on Windows
        except OSError:
            pass

    def public(self) -> dict:
        k = self.api_key
        return {"model": self.model, "api_key_set": bool(k), "api_key_hint": f"…{k[-4:]}" if k else ""}