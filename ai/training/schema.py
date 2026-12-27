"""Standardized record schema for the MHAstry Unified AI Engine (M-UAE) dataset pipeline.

Every student and recruiter training example shares this single JSONL contract
with strict license, consent, PII, and provenance metadata.
"""
from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

TaskCategory = Literal[
    "general_education",
    "academic_subjects",
    "programming",
    "technical_concepts",
    "interview_questions",
    "interview_answers",
    "interview_evaluation",
    "resume_creation",
    "resume_optimization",
    "resume_parsing",
    "job_descriptions",
    "skill_extraction",
    "resume_to_job_matching",
    "candidate_evaluation",
    "recruiter_assistance",
    "agent_instructions",
    "tool_use_examples",
    "application_workflows",
]

Difficulty = Literal["beginner", "intermediate", "advanced", "professional"]
ConsentStatus = Literal["original_mastry", "public_open_license", "explicitly_consented", "synthetic_approved", "unconsented"]
PIIClassification = Literal["none", "anonymized", "contains_pii"]
ReviewerStatus = Literal["approved", "pending_review", "rejected"]

# Only commercially permissible open licenses & original/consented MHAstry sources may enter training.
ALLOWED_COMMERCIAL_LICENSES: frozenset[str] = frozenset({
    "apache-2.0",
    "mit",
    "cc-by-4.0",
    "cc0-1.0",
    "bsd-3-clause",
    "isc",
    "mastry-original",
    "synthetic-clean",
    "eu-esco-cc-by-4.0",
    "onet-cc-by-4.0",
})


class TrainingRecord(BaseModel):
    record_id: str = Field(min_length=3, max_length=80)
    task_category: TaskCategory
    language: str = Field(default="en", min_length=2, max_length=20)
    input: str = Field(min_length=5, max_length=16000)
    expected_output: str = Field(min_length=5, max_length=24000)
    domain: str = Field(min_length=2, max_length=80)
    subject: str = Field(min_length=2, max_length=100)
    topic: str = Field(min_length=2, max_length=160)
    difficulty: Difficulty = "intermediate"
    data_source: str = Field(min_length=2, max_length=200)
    source_license: str = Field(min_length=2, max_length=80)
    consent_status: ConsentStatus = "original_mastry"
    pii_classification: PIIClassification = "none"
    reviewer_status: ReviewerStatus = "pending_review"
    quality_score: float = Field(default=0.8, ge=0.0, le=1.0)
    dataset_version: str = Field(default="muae-v1", min_length=2, max_length=40)
    collection_date: str = Field(default_factory=lambda: date.today().isoformat())

    def to_chat_messages(self, system_prompt: str) -> dict[str, list[dict[str, str]]]:
        """Format as standard ChatML / SFT message list for TRL SFTTrainer."""
        return {
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": self.input},
                {"role": "assistant", "content": self.expected_output},
            ]
        }
