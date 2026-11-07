from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    agent_factory: str = ""
    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    model: str = "nvidia/nemotron-3.5-super-vl:free"
    data_dir: Path = Path("./data")
    cors_origins: str = "http://localhost:3000"
    approval_tools: str = "write_file,edit_file,execute"
    system_prompt: str = "You are a capable deep agent. Plan with todos, use files as scratch space, and delegate when useful."

    @property
    def approval_set(self) -> set[str]:
        return {t.strip() for t in self.approval_tools.split(",") if t.strip()}


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)