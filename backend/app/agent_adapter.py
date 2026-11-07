"""Bridge between this UI backend and YOUR existing Python Deep Agent.

Set AGENT_FACTORY=your_pkg.module:build_agent. The function may declare any of:
  tools, checkpointer, interrupt_on, model
Only the keyword args it declares are passed (or all, if it takes **kwargs).
"""
import importlib
import inspect
from typing import Any

from langchain_openai import ChatOpenAI

from .config import settings


def _load_factory():
    if not settings.agent_factory:
        return None
    mod, _, fn = settings.agent_factory.partition(":")
    return getattr(importlib.import_module(mod), fn)


def make_model(rt) -> ChatOpenAI:
    return ChatOpenAI(
        model=rt.model,
        api_key=rt.api_key or "unset",  # a missing key shows up as a 401 in the UI, not a startup crash
        base_url=settings.openrouter_base_url,
        streaming=True,
    )


def build_agent(tools: list[Any], checkpointer: Any, interrupt_on: dict[str, Any], model: Any):
    kwargs = {"tools": tools, "checkpointer": checkpointer, "interrupt_on": interrupt_on, "model": model}
    factory = _load_factory()
    if factory is None:
        from deepagents import create_deep_agent

        return create_deep_agent(system_prompt=settings.system_prompt, **kwargs)

    params = inspect.signature(factory).parameters
    var_kw = any(p.kind is inspect.Parameter.VAR_KEYWORD for p in params.values())
    agent = factory(**{k: v for k, v in kwargs.items() if var_kw or k in params})
    if getattr(agent, "checkpointer", None) in (None, False):
        agent.checkpointer = checkpointer
    return agent