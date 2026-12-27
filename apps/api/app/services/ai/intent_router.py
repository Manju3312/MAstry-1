"""Unified Intent Router: task classification, language detection, RAG gating, and specialist selection."""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.services.ai_agents.registry import AgentSpec, get_agent_spec, route_intent_to_agent

_TELUGU_SCRIPT = re.compile(r"[\u0C00-\u0C7F]")
_TELUGU_LATIN = re.compile(
    r"\b(ela|cheppu|chey|cheyi|cheyyi|entha|ekkada|enduku|naku|naaku|manam|meeru|ippudu|kavali|kaavali|ardham|ayyindhi|undi|undhi|unna|pettu|chudu|choodu|gurinchi|telugu)\b",
    re.I,
)

# Queries clearly about MHAstry platform, jobs, applications, verification, policies, DSA prep, exams, or industry playbooks.
_PLATFORM_RAG_HINTS = re.compile(
    r"\b(mastry|verif(?:y|ied|ication)|badge|auto[- ]?apply|approval|payload|recruiter|student hub|community|"
    r"discord|eligibility|backlogs?|cgpa|resume|ats|cover letter|screening|interview|exam|aptitude|practice|"
    r"policy|policies|password|database|system prompt|tier|pricing|subscription|notifications?|saved jobs?|"
    r"applications?|applied|hiring|pipeline|shortlist|reject|campus|placement|career|roadmap|job|internship|"
    r"vacancy|vacancies|deadline|fresher|dsa\s+(?:roadmap|sheet|pattern|prep|preparation)|system\s+design|"
    r"gate|jee|neet|upsc|cat\s+exam|ssc|ibps|clat|cfa|non[- ]?it|supply\s+chain|investment\s+banking|"
    r"pharma|clinical\s+trial|regulatory\s+affairs|mechanical|civil\s+engineering|vlsi|embedded|agritech|"
    r"star\s+method|case\s+study|leetcode|interview\s+pattern|sliding\s+window|two\s+pointers|monoton(?:ic)?\s+stack|"
    r"segment\s+tree|fenwick|disjoint\s+set|knapsack)\b",
    re.I,
)

_GENERAL_NON_RAG_HINTS = re.compile(
    r"^(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|who are you|what can you do)\b|"
    r"\b(calculate|solve|derivative|integral|matrix|eigenvalue|factorial|fibonacci|regex|syntax|compile|"
    r"zero division|big[- ]?o|quicksort|mergesort|bfs|dfs|dynamic programming|tcp vs udp|http/2|acid)\b",
    re.I,
)

# Queries that plausibly need live platform data via tools. Gates the tool loop
# so pure learning/chat questions skip 1-2 extra LLM round-trips entirely.
_LIVE_DATA_HINTS = re.compile(
    r"\b(?:my|our)\s+(?:jobs?|applications?|applicants?|resumes?|resume|profile|skills?|interviews?|"
    r"saved|memory|learning|progress|pipeline|org(?:anization)?|team|candidates?|cover\s*letters?|"
    r"stats|usage|dashboard|messages?|conversations?)\b"
    r"|\b(?:find|search|show|list|check|analy[sz]e|compare|match|tailor|score|track|schedule|prepare|"
    r"generate|build|draft|review|apply)\b[^.?!]{0,80}\b(?:jobs?|resumes?|applications?|candidates?|"
    r"pipeline|interviews?|cover\s*letters?|tests?|quiz(?:zes)?|ats|eligib\w*|shortlist\w*)\b"
    r"|\b(?:tailor\w*|ats\s*score|eligib\w*|auto[- ]?apply|apply\s+to|who\s+applied|applicant\w*|"
    r"pipeline|shortlist\w*|hiring\s+(?:pipeline|analytics|report)|"
    r"platform\s+(?:stats|usage|docs?|guidelines?|polic\w+)|how\s+many\s+(?:users|jobs|applications|students))\b",
    re.I,
)

# Specialist agents whose purpose is live platform data — always allow tools.
_TOOL_HEAVY_AGENTS = {
    "job-discovery",
    "job-matching",
    "application-agent",
    "candidate",
    "jd-assistant",
    "candidate-assistant",
    "hiring-insights",
    "resume-optimizer",
}

_AGENT_TO_TASK: dict[str, str] = {
    "coding": "coding",
    "project-builder": "coding",
    "tutor": "tutor",
    "exam-prep": "exam",
    "resume-optimizer": "resume",
    "cover-letter": "resume",
    "career-research": "research",
    "job-discovery": "career",
    "job-matching": "career",
    "application-agent": "career",
    "interview": "career",
    "candidate": "career",
    "jd-assistant": "recruiter",
    "candidate-assistant": "recruiter",
    "hiring-insights": "recruiter",
}


@dataclass(frozen=True)
class RoutingDecision:
    agent: AgentSpec
    task_type: str
    language: str  # "en" | "te-en"
    should_use_rag: bool
    should_use_tools: bool
    is_math_or_code: bool


def detect_language(message: str) -> str:
    text = message or ""
    if _TELUGU_SCRIPT.search(text) or len(_TELUGU_LATIN.findall(text)) >= 1:
        return "te-en"
    return "en"


def should_retrieve_platform_rag(message: str, agent_id: str) -> bool:
    """Only query MHAstry pgvector docs when the question benefits from platform/domain playbooks.

    Prevents forcing greetings, pure math, and standalone coding syntax questions
    through MHAstry product documentation.
    """
    text = (message or "").strip()
    if len(text) < 8:
        return False
    if agent_id in {"platform", "job-matching", "application-agent", "jd-assistant", "candidate-assistant", "hiring-insights"}:
        return True
    if _PLATFORM_RAG_HINTS.search(text):
        return True
    if _GENERAL_NON_RAG_HINTS.search(text):
        return False
    return False


def route_request(
    message: str,
    role_set: set[str],
    requested_agent_id: str | None = None,
) -> RoutingDecision:
    selected = get_agent_spec(requested_agent_id)
    if selected.id == "orchestrator" or not (role_set & selected.roles):
        active = route_intent_to_agent(message, role_set)
    else:
        active = selected

    task_type = _AGENT_TO_TASK.get(active.id, "general")
    is_math_or_code = bool(
        task_type == "coding"
        or re.search(r"\b(calculate|solve|equation|derivative|integral|matrix|sql|python|typescript|javascript|java|c\+\+|debug|error|traceback)\b", message or "", re.I)
    )
    if task_type == "general" and re.search(r"\b(calculate|solve|derivative|integral|probability|algebra)\b", message or "", re.I):
        task_type = "math"

    return RoutingDecision(
        agent=active,
        task_type=task_type,
        language=detect_language(message),
        should_use_rag=should_retrieve_platform_rag(message, active.id),
        should_use_tools=active.id in _TOOL_HEAVY_AGENTS or bool(_LIVE_DATA_HINTS.search(message or "")),
        is_math_or_code=is_math_or_code,
    )
