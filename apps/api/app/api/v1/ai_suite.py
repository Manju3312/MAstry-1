"""MHAstry AI Specialist Suite APIs:
- GET  /ai/agents                       list specialist agents for caller's role
- CRUD /ai/memory                       candidate-isolated personal AI memory
- CRUD /ai/learning                     AI Tutor learning progress & weak areas
- GET/POST /ai/practice-tests           Exam Prep test generator + AI grading
- GET/POST/PATCH /ai/cover-letters      Cover Letter writer + Markdown download
- POST /ai/jobs/{job_id}/match          Deterministic-first hybrid job matching
- POST /ai/attachments/extract          Safe document text extraction for chat
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.dependencies import get_active_role_names, get_current_user, require_roles
from app.core.database import get_db
from app.integrations.llm import chat_json
from app.models.entities import (
    AICoverLetter,
    AILearningProgress,
    AIMemoryItem,
    AIPracticeTest,
    Job,
    Organization,
    Profile,
    Resume,
    StudentProfile,
    UserSkill,
)
from app.services.ai_agents import list_agents_for_roles
from app.services.ats import calculate_job_match_score, resolve_default_resume

router = APIRouter(prefix="/ai", tags=["ai-suite"])

MAX_CHAT_ATTACHMENT_BYTES = 5 * 1024 * 1024
ALLOWED_CHAT_EXT = {".pdf", ".docx", ".pptx", ".txt", ".md", ".csv", ".json", ".html", ".htm"}


# ---------------------------------------------------------------------------
# Specialist Agents Catalog
# ---------------------------------------------------------------------------

@router.get("/agents")
def list_specialist_agents(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    roles = get_active_role_names(db, user.id)
    return {"agents": list_agents_for_roles(roles)}


# ---------------------------------------------------------------------------
# Personal AI Memory (strictly isolated per user)
# ---------------------------------------------------------------------------

class MemoryCreateRequest(BaseModel):
    category: str = Field(default="goal", max_length=60)
    memory_key: str = Field(min_length=2, max_length=160)
    memory_value: str = Field(min_length=1, max_length=2000)
    provenance: str = "user_stated"
    confidence: float = Field(default=0.90, ge=0.0, le=1.0)
    expires_at: str | None = None


class MemoryUpdateRequest(BaseModel):
    memory_value: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=60)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    expires_at: str | None = None
    is_active: bool | None = None


def _parse_optional_dt(raw: str | None) -> datetime | None:
    if not raw or not raw.strip():
        return None
    val = raw.strip().replace("Z", "+00:00")
    dt = datetime.fromisoformat(val)
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _serialize_memory(m: AIMemoryItem) -> dict[str, Any]:
    from app.services.ai.memory_engine import serialize_memory
    return serialize_memory(m)


@router.get("/memory")
def list_memory(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.services.ai.memory_engine import list_active_memories
    rows = list_active_memories(db, user.id, limit=50)
    db.commit()
    return [_serialize_memory(r) for r in rows]


@router.post("/memory", status_code=201)
def create_memory(payload: MemoryCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.services.ai.memory_engine import upsert_memory
    try:
        exp = _parse_optional_dt(payload.expires_at)
    except ValueError as exc:
        raise HTTPException(422, "Invalid expires_at ISO timestamp.") from exc
    row = upsert_memory(
        db,
        user.id,
        category=payload.category,
        memory_key=payload.memory_key,
        memory_value=payload.memory_value,
        provenance=payload.provenance,
        confidence=payload.confidence,
        expires_at=exp,
    )
    db.commit()
    db.refresh(row)
    return _serialize_memory(row)


@router.post("/memory/consolidate")
def consolidate_memory(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.services.ai.memory_engine import consolidate_duplicates, expire_stale_memories
    expired = expire_stale_memories(db, user.id)
    merged = consolidate_duplicates(db, user.id)
    db.commit()
    return {"expired": expired, "deduplicated": merged}


@router.patch("/memory/{memory_id}")
def update_memory(memory_id: str, payload: MemoryUpdateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.get(AIMemoryItem, memory_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Memory item not found.")
    if payload.memory_value is not None:
        row.memory_value = payload.memory_value.strip()
    if payload.category is not None:
        from app.services.ai.memory_engine import normalize_category
        row.category = normalize_category(payload.category)
    if payload.confidence is not None:
        row.confidence = min(payload.confidence, 0.75) if row.provenance == "inferred" else payload.confidence
    if payload.expires_at is not None:
        try:
            row.expires_at = _parse_optional_dt(payload.expires_at)
        except ValueError as exc:
            raise HTTPException(422, "Invalid expires_at ISO timestamp.") from exc
    if payload.is_active is not None:
        row.is_active = payload.is_active
    db.commit()
    db.refresh(row)
    return _serialize_memory(row)


@router.delete("/memory/{memory_id}")
def delete_memory(memory_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.get(AIMemoryItem, memory_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Memory item not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": memory_id}


# ---------------------------------------------------------------------------
# AI Tutor Learning Progress
# ---------------------------------------------------------------------------

class LearningUpsertRequest(BaseModel):
    subject: str = Field(min_length=2, max_length=120)
    topic: str = Field(min_length=2, max_length=180)
    mode: str = "beginner"
    mastery_percent: int = Field(default=0, ge=0, le=100)
    completed_lessons: list[str] = Field(default_factory=list)
    weak_areas: list[str] = Field(default_factory=list)


def _serialize_learning(p: AILearningProgress) -> dict[str, Any]:
    return {
        "id": p.id,
        "subject": p.subject,
        "topic": p.topic,
        "mode": p.mode,
        "mastery_percent": p.mastery_percent,
        "completed_lessons": list(p.completed_lessons or []),
        "weak_areas": list(p.weak_areas or []),
        "last_studied_at": p.last_studied_at.isoformat() if p.last_studied_at else None,
    }


@router.get("/learning")
def list_learning_progress(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(AILearningProgress).filter_by(user_id=user.id).order_by(AILearningProgress.updated_at.desc()).all()
    return [_serialize_learning(r) for r in rows]


@router.post("/learning", status_code=201)
def save_learning_progress(payload: LearningUpsertRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    mode = payload.mode if payload.mode in {"beginner", "intermediate", "advanced", "exam", "interview", "project"} else "beginner"
    row = (
        db.query(AILearningProgress)
        .filter_by(user_id=user.id, subject=payload.subject.strip(), topic=payload.topic.strip())
        .first()
    )
    now = datetime.now(timezone.utc)
    if row:
        row.mode = mode
        row.mastery_percent = payload.mastery_percent
        row.completed_lessons = payload.completed_lessons
        row.weak_areas = payload.weak_areas
        row.last_studied_at = now
    else:
        row = AILearningProgress(
            user_id=user.id,
            subject=payload.subject.strip(),
            topic=payload.topic.strip(),
            mode=mode,
            mastery_percent=payload.mastery_percent,
            completed_lessons=payload.completed_lessons,
            weak_areas=payload.weak_areas,
            last_studied_at=now,
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_learning(row)


# ---------------------------------------------------------------------------
# AI Exam Prep — Practice Tests
# ---------------------------------------------------------------------------

class PracticeTestCreateRequest(BaseModel):
    subject: str = Field(min_length=2, max_length=120)
    topic: str = Field(min_length=2, max_length=180)
    exam_pattern: str = "mcq"
    difficulty: str = "intermediate"
    count: int = Field(default=5, ge=3, le=10)


class PracticeTestSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)


def _serialize_test(t: AIPracticeTest) -> dict[str, Any]:
    return {
        "id": t.id,
        "subject": t.subject,
        "topic": t.topic,
        "exam_pattern": t.exam_pattern,
        "difficulty": t.difficulty,
        "questions": list(t.questions_json or []),
        "answers": dict(t.answers_json or {}),
        "evaluation": dict(t.evaluation_json or {}),
        "score": t.score,
        "status": t.status,
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
    }


@router.get("/practice-tests")
def list_practice_tests(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(AIPracticeTest).filter_by(user_id=user.id).order_by(AIPracticeTest.created_at.desc()).limit(20).all()
    return [_serialize_test(r) for r in rows]


@router.post("/practice-tests/generate", status_code=201)
def generate_practice_test(payload: PracticeTestCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    ai_out = chat_json(
        (
            "You are the MHAstry AI Exam Preparation Agent. Generate original PRACTICE questions (never claim they are official past papers).\n"
            "Return strict JSON: {\"questions\": [{\"id\": \"q1\", \"question\": \"...\", \"type\": \"mcq\"|\"descriptive\", "
            "\"options\": [\"A\", \"B\", \"C\", \"D\"], \"correct_answer\": \"...\", \"explanation\": \"...\"}]}"
        ),
        f"Subject: {payload.subject}\nTopic: {payload.topic}\nPattern: {payload.exam_pattern}\nDifficulty: {payload.difficulty}\nCount: {payload.count}",
        timeout=25.0,
    )
    if not ai_out or not isinstance(ai_out.get("questions"), list) or len(ai_out["questions"]) == 0:
        raise HTTPException(503, "AI provider could not generate practice questions right now. Please retry.")
    qs = ai_out["questions"][: payload.count]
    row = AIPracticeTest(
        user_id=user.id,
        subject=payload.subject.strip(),
        topic=payload.topic.strip(),
        exam_pattern=payload.exam_pattern.strip() or "mcq",
        difficulty=payload.difficulty.strip() or "intermediate",
        questions_json=qs,
        status="generated",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_test(row)


@router.post("/practice-tests/{test_id}/submit")
def submit_practice_test(test_id: str, payload: PracticeTestSubmitRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.get(AIPracticeTest, test_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Practice test not found.")
    questions = list(row.questions_json or [])
    correct = 0
    results: list[dict[str, Any]] = []
    weak_topics: list[str] = []
    for idx, q in enumerate(questions):
        qid = str(q.get("id") or f"q{idx + 1}")
        expected = str(q.get("correct_answer") or "").strip()
        given = str(payload.answers.get(qid) or "").strip()
        is_right = bool(expected and given and given.lower() == expected.lower())
        if is_right:
            correct += 1
        elif q.get("question"):
            weak_topics.append(str(q["question"])[:100])
        results.append({
            "id": qid,
            "given": given,
            "correct_answer": expected,
            "is_correct": is_right,
            "explanation": q.get("explanation") or "",
        })
    score = round(100 * correct / max(len(questions), 1))
    row.answers_json = payload.answers
    row.evaluation_json = {"correct": correct, "total": len(questions), "items": results, "weak_areas": weak_topics[:4]}
    row.score = score
    row.status = "evaluated"
    row.completed_at = datetime.now(timezone.utc)
    # Feed score straight into learning progress
    prog = db.query(AILearningProgress).filter_by(user_id=user.id, subject=row.subject, topic=row.topic).first()
    if prog:
        prog.mastery_percent = max(prog.mastery_percent, score)
        prog.weak_areas = weak_topics[:4]
        prog.last_studied_at = datetime.now(timezone.utc)
    else:
        db.add(AILearningProgress(
            user_id=user.id,
            subject=row.subject,
            topic=row.topic,
            mode="exam",
            mastery_percent=score,
            weak_areas=weak_topics[:4],
        ))
    db.commit()
    db.refresh(row)
    return _serialize_test(row)


# ---------------------------------------------------------------------------
# AI Cover Letters
# ---------------------------------------------------------------------------

class CoverLetterGenerateRequest(BaseModel):
    job_id: str | None = None
    resume_id: str | None = None
    company_name: str | None = None
    job_title: str | None = None
    extra_notes: str | None = None


class CoverLetterUpdateRequest(BaseModel):
    content_markdown: str = Field(min_length=20)
    status: str | None = None


def _serialize_cl(cl: AICoverLetter) -> dict[str, Any]:
    return {
        "id": cl.id,
        "job_id": cl.job_id,
        "resume_id": cl.resume_id,
        "company_name": cl.company_name,
        "job_title": cl.job_title,
        "content_markdown": cl.content_markdown,
        "status": cl.status,
        "updated_at": cl.updated_at.isoformat() if cl.updated_at else None,
    }


@router.get("/cover-letters")
def list_cover_letters(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(AICoverLetter).filter_by(user_id=user.id).order_by(AICoverLetter.updated_at.desc()).all()
    return [_serialize_cl(r) for r in rows]


@router.post("/cover-letters/generate", status_code=201)
def generate_cover_letter(payload: CoverLetterGenerateRequest, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    job = db.get(Job, payload.job_id) if payload.job_id else None
    org = db.get(Organization, job.organization_id) if job else None
    company = (org.name if org else None) or (payload.company_name or "").strip() or "Hiring Team"
    title = (job.title if job else None) or (payload.job_title or "").strip() or "Target Role"
    resume = resolve_default_resume(user.id, db, resume_id=payload.resume_id)
    student = db.get(StudentProfile, user.id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]

    ai_out = chat_json(
        (
            "You are the MHAstry AI Cover Letter Agent. Write a crisp, factual, company-specific cover letter in Markdown "
            "using ONLY verified candidate information. NEVER fabricate employers, degrees, dates, or achievements.\n"
            "Return strict JSON: {\"content_markdown\": \"...\"}"
        ),
        (
            f"Candidate: {user.full_name} ({user.email})\n"
            f"Education: {student.degree if student else ''} {student.branch if student else ''} at {student.college_name if student else ''}\n"
            f"Skills: {', '.join(skills)}\n"
            f"Resume Excerpt:\n{(resume.raw_text or '')[:3500] if resume else ''}\n\n"
            f"Target Company: {company}\nRole: {title}\n"
            f"Job Description:\n{(job.description or '')[:2000] if job else payload.extra_notes or ''}\n"
            f"Extra Notes: {payload.extra_notes or ''}"
        ),
        timeout=25.0,
    )
    if not ai_out or not isinstance(ai_out.get("content_markdown"), str) or not ai_out["content_markdown"].strip():
        raise HTTPException(503, "AI provider could not generate the cover letter right now. Please retry.")

    row = AICoverLetter(
        user_id=user.id,
        job_id=job.id if job else None,
        resume_id=resume.id if resume else None,
        company_name=company,
        job_title=title,
        content_markdown=ai_out["content_markdown"].strip(),
        status="draft",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_cl(row)


@router.patch("/cover-letters/{cl_id}")
def update_cover_letter(cl_id: str, payload: CoverLetterUpdateRequest, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    row = db.get(AICoverLetter, cl_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Cover letter not found.")
    row.content_markdown = payload.content_markdown.strip()
    if payload.status in {"draft", "approved", "archived"}:
        row.status = payload.status
    db.commit()
    db.refresh(row)
    return _serialize_cl(row)


@router.get("/cover-letters/{cl_id}/download")
def download_cover_letter(cl_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    row = db.get(AICoverLetter, cl_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Cover letter not found.")
    fname = f"cover-letter-{row.company_name.lower().replace(' ', '-')[:30]}.md"
    return PlainTextResponse(
        content=row.content_markdown,
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.delete("/cover-letters/{cl_id}")
def delete_cover_letter(cl_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    row = db.get(AICoverLetter, cl_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Cover letter not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": cl_id}


# ---------------------------------------------------------------------------
# Hybrid Deterministic-First Job Match Endpoint
# ---------------------------------------------------------------------------

@router.post("/jobs/{job_id}/match")
def hybrid_job_match(job_id: str, resume_id: str | None = None, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Verified job not found.")
    student = db.get(StudentProfile, user.id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    resume = resolve_default_resume(user.id, db, resume_id=resume_id)
    match = calculate_job_match_score(resume.raw_text if resume else "", job, student, skills)
    # Deterministic eligibility layer ALWAYS governs final eligibility verdict!
    if job.deadline_at:
        dl = job.deadline_at if job.deadline_at.tzinfo else job.deadline_at.replace(tzinfo=timezone.utc)
        if dl < datetime.now(timezone.utc):
            match["eligibility_passed"] = False
            match["eligibility_reasons"].append("Application deadline has passed.")
    return {
        "job_id": job.id,
        "job_title": job.title,
        "resume_used": resume.file_name if resume else None,
        "eligibility_status": "eligible" if match["eligibility_passed"] else "ineligible",
        "eligibility_reasons": match["eligibility_reasons"],
        "match_score": match["score"],
        "label": "Ineligible (mandatory check failed)" if not match["eligibility_passed"] else match["label"],
        "matched_skills": match["matched_keywords"],
        "missing_skills": match["missing_keywords"],
        "breakdown": match["breakdown"],
    }


# ---------------------------------------------------------------------------
# Multimodal Attachment Extraction for ChatGPT-style Composer
# ---------------------------------------------------------------------------

@router.post("/attachments/extract")
async def extract_chat_attachment(file: UploadFile = File(...), user: Profile = Depends(get_current_user)):
    name = (file.filename or "attachment.txt").strip()
    ext = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_CHAT_EXT:
        raise HTTPException(415, "Supported file types: PDF, DOCX, PPTX, TXT, MD, CSV, JSON, HTML.")
    raw = await file.read()
    if not raw:
        raise HTTPException(400, "Uploaded file is empty.")
    if len(raw) > MAX_CHAT_ATTACHMENT_BYTES:
        raise HTTPException(413, "Maximum chat attachment size is 5 MB.")
    if ext == ".pdf" and not raw.startswith(b"%PDF-"):
        raise HTTPException(415, "Invalid PDF file.")
    from app.api.v1.ai import _extract_document_text
    try:
        text = _extract_document_text(name, raw).strip()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(422, f"Could not extract text from file: {exc}") from exc
    return {
        "file_name": name,
        "char_count": len(text),
        "excerpt": text[:3500],
    }
