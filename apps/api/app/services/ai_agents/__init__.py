"""MHAstry AI modular specialist agents registry."""
from .registry import (
    SPECIALIST_AGENTS,
    get_agent_spec,
    list_agents_for_roles,
    route_intent_to_agent,
)

__all__ = [
    "SPECIALIST_AGENTS",
    "get_agent_spec",
    "list_agents_for_roles",
    "route_intent_to_agent",
]
