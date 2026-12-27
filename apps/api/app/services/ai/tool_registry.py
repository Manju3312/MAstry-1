"""Central Pydantic-validated tool registry for MHAstry AI capabilities."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.models.entities import Profile

ALL_ROLES = frozenset({"student", "recruiter", "employer_admin", "institution_admin", "campus", "admin"})
STUDENT_ROLE = frozenset({"student"})
RECRUITER_ROLES = frozenset({"recruiter", "employer_admin"})
CAMPUS_ROLES = frozenset({"institution_admin", "campus"})
ADMIN_ROLE = frozenset({"admin"})


class EmptyArgs(BaseModel):
    pass


class SearchJobsArgs(BaseModel):
    query: str = Field(default="", max_length=200)
    limit: int = Field(default=5, ge=1, le=10)


class JobRefArgs(BaseModel):
    ref: str = Field(min_length=1, max_length=200)


class OptionalJobRefArgs(BaseModel):
    job_ref: str = Field(default="", max_length=200)


class RequiredJobRefArgs(BaseModel):
    job_ref: str = Field(min_length=1, max_length=200)


class SearchDocsArgs(BaseModel):
    query: str = Field(min_length=1, max_length=400)


class TopicArgs(BaseModel):
    topic: str = Field(min_length=2, max_length=200)
    level: str = Field(default="beginner", max_length=40)


class QuizArgs(BaseModel):
    subject: str = Field(min_length=2, max_length=120)
    topic: str = Field(min_length=2, max_length=180)
    count: int = Field(default=3, ge=1, le=5)


class TailorResumeArgs(BaseModel):
    job_ref: str = Field(default="", max_length=200)
    job_title: str = Field(default="", max_length=200)
    company_name: str = Field(default="", max_length=200)
    company_description: str = Field(default="", max_length=8000)
    resume_id: str = Field(default="", max_length=80)


class CodeArgs(BaseModel):
    language: str = Field(default="python", max_length=40)
    code: str = Field(min_length=1, max_length=4000)
    error_message: str = Field(default="", max_length=1000)


@dataclass(frozen=True)
class ToolDefinition:
    name: str
    category: str
    description: str
    roles: frozenset[str]
    schema: type[BaseModel]
    handler: Callable[[Session, Profile, BaseModel], dict[str, Any]]
    requires_write_approval: bool = False
    timeout_seconds: float = 8.0
    gemini_params: dict[str, Any] = field(default_factory=lambda: {"type": "OBJECT", "properties": {}})


def to_gemini_declarations(tools: list[ToolDefinition]) -> list[dict[str, Any]]:
    return [
        {
            "name": t.name,
            "description": t.description,
            "parameters": t.gemini_params,
        }
        for t in tools
    ]


def filter_tools_for_roles(tools: dict[str, ToolDefinition], roles: set[str]) -> list[ToolDefinition]:
    return [t for t in tools.values() if roles & t.roles]
