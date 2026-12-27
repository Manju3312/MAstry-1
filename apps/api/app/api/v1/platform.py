from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ai.prompts.education_domain import MASTRY_MOCK_INTERVIEW_GRADE_PROMPT
from ai.tools.career_tools import prepare_mock_interview
from app.auth.dependencies import get_current_user, get_optional_user
from app.core.database import get_db
from app.integrations.email import get_preference
from app.integrations.llm import chat_json
from app.models.entities import (
    MockInterviewSession,
    Notification,
    NotificationPreference,
    Profile,
    StudentProfile,
    SupportTicket,
)
from app.schemas.payloads import MockInterviewRequest, NotificationPreferencesUpdate, SupportTicketRequest

router = APIRouter(tags=["platform"])


@router.get("/notifications")
def list_notifications(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Notification).filter_by(user_id=user.id).order_by(Notification.created_at.desc()).limit(100).all()
    return [{"id": n.id, "title": n.title, "body": n.body, "kind": n.kind, "read": n.read, "action_url": n.action_url, "created_at": n.created_at.isoformat()} for n in rows]


PREFERENCE_FIELDS = (
    "email_enabled", "in_app_enabled", "community_mentions", "job_alerts",
    "application_updates", "interview_notifications", "recruiter_notifications",
    "announcements", "security_alerts",
)


def _serialize_preferences(pref: NotificationPreference) -> dict:
    return {f: getattr(pref, f) for f in PREFERENCE_FIELDS}


@router.get("/notifications/preferences")
def get_notification_preferences(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_preferences(get_preference(db, user.id))


@router.put("/notifications/preferences")
def update_notification_preferences(payload: NotificationPreferencesUpdate, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = get_preference(db, user.id)
    # Essential account/security communications cannot be disabled
    for field in PREFERENCE_FIELDS:
        val = getattr(payload, field)
        if val is not None:
            setattr(pref, field, val)
    pref.security_alerts = True
    db.commit()
    return _serialize_preferences(pref)


@router.post("/notifications/read-all")
def mark_all_read(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    updated = (
        db.query(Notification)
        .filter_by(user_id=user.id, read=False)
        .update({"read": True})
    )
    db.commit()
    return {"updated": updated}


@router.post("/notifications/{notification_id}/read")
def mark_read(notification_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notification not found.")
    n.read = True
    db.commit()
    return {"id": n.id, "read": True}


@router.delete("/notifications/{notification_id}")
def delete_notification(notification_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notification not found.")
    db.delete(n)
    db.commit()
    return {"deleted": True, "id": notification_id}


@router.get("/interviews/questions")
def get_mock_questions(
    role: str = "AI Engineer",
    viewer: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    sp = db.get(StudentProfile, viewer.id) if viewer else None
    return {
        "role": role,
        "questions": prepare_mock_interview(role, degree=sp.degree if sp else None, branch=sp.branch if sp else None),
    }


@router.get("/interviews/sessions")
def list_mock_sessions(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(MockInterviewSession).filter_by(user_id=user.id).order_by(MockInterviewSession.created_at.desc()).all()
    return [{"id": r.id, "target_role": r.target_role, "question": r.question, "score": r.score, "feedback": r.feedback_json, "created_at": r.created_at.isoformat()} for r in rows]


@router.post("/interviews/sessions", status_code=201)
def submit_mock_session(payload: MockInterviewRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    words = len(payload.answer.split())
    sp = db.get(StudentProfile, user.id)
    llm_eval = chat_json(
        MASTRY_MOCK_INTERVIEW_GRADE_PROMPT,
        (
            f"Candidate Degree/Branch: {sp.degree if sp else ''} {sp.branch if sp else ''}\n"
            f"Target Role: {payload.target_role}\nQuestion: {payload.question}\nCandidate Answer: {payload.answer}"
        ),
    )
    if llm_eval and isinstance(llm_eval.get("score"), (int, float)):
        score = max(0, min(100, int(llm_eval["score"])))
        feedback = {
            "clarity": str(llm_eval.get("clarity") or "Evaluated by AI interviewer"),
            "evidence": str(llm_eval.get("evidence") or "Feedback provided"),
            "word_count": words,
            "evaluator": "llm",
        }
    else:
        has_example = any(w in payload.answer.lower() for w in ("built", "implemented", "deployed", "metric", "improved", "reduced", "tested"))
        score = min(100, 45 + min(30, words // 3) + (20 if has_example else 0))
        feedback = {
            "clarity": "Clear structure" if words >= 35 else "Add concrete context and outcomes",
            "evidence": "Includes technical action/outcome" if has_example else "Add measurable project results",
            "word_count": words,
            "evaluator": "rubric",
        }
    row = MockInterviewSession(user_id=user.id, target_role=payload.target_role, question=payload.question, answer=payload.answer, score=score, feedback_json=feedback)
    db.add(row)
    db.commit()
    return {"id": row.id, "score": score, "feedback": feedback}


@router.delete("/interviews/sessions/{session_id}")
def delete_mock_session(session_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.get(MockInterviewSession, session_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Mock interview session not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": session_id}


@router.post("/support/tickets", status_code=201)
def create_support_ticket(payload: SupportTicketRequest, viewer: Profile | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    row = SupportTicket(user_id=viewer.id if viewer else None, email=payload.email, subject=payload.subject, message=payload.message)
    db.add(row)
    db.commit()
    return {"id": row.id, "status": row.status, "message": "Support ticket recorded."}
