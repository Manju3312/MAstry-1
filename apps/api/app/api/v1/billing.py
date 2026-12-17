from __future__ import annotations

import hashlib
import hmac
import json
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session
from ai.prompts.education_domain import MASTRY_MOCK_INTERVIEW_GRADE_PROMPT
from ai.tools.career_tools import prepare_mock_interview
from app.auth.dependencies import get_current_user, get_optional_user
from app.core.config import settings
from app.core.database import get_db
from app.integrations.llm import chat_json
from app.integrations.razorpay_client import create_razorpay_order, razorpay_configured
from app.integrations.email import get_preference
from app.models.entities import (
    Invoice,
    MockInterviewSession,
    Notification,
    NotificationPreference,
    Payment,
    Plan,
    Profile,
    StudentProfile,
    Subscription,
    SupportTicket,
)
from app.schemas.payloads import MockInterviewRequest, NotificationPreferencesUpdate, SupportTicketRequest

router = APIRouter(tags=["platform"])


@router.get("/billing/plans")
def list_plans(db: Session = Depends(get_db)):
    rows = db.query(Plan).filter_by(active=True).order_by(Plan.price_inr.asc()).all()
    return [{"id": p.id, "code": p.code, "name": p.name, "audience": p.audience, "price_inr": p.price_inr, "billing_cycle": p.billing_cycle, "features": p.features_json} for p in rows]


@router.post("/billing/orders", status_code=201)
def create_billing_order(plan_code: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    plan = db.query(Plan).filter_by(code=plan_code, active=True).first()
    if not plan:
        raise HTTPException(404, "Plan not found.")
    if plan.price_inr <= 0:
        sub = Subscription(user_id=user.id, plan_id=plan.id, status="active")
        db.add(sub)
        db.commit()
        return {"subscription_id": sub.id, "order_id": None, "plan": plan.name, "amount_inr": 0, "currency": "INR", "provider": "free"}

    if not razorpay_configured():
        raise HTTPException(503, "Razorpay payment gateway keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.")

    try:
        rz_order = create_razorpay_order(plan.price_inr, f"mastry_{user.id[:8]}_{secrets.token_hex(4)}", {"plan_code": plan.code, "user_id": user.id})
    except Exception as exc:
        raise HTTPException(502, f"Unable to create Razorpay order: {exc}") from exc

    payment = Payment(user_id=user.id, provider="razorpay", provider_order_id=rz_order["order_id"], amount_inr=plan.price_inr, status="created")
    db.add(payment)
    db.commit()
    return {
        "payment_id": payment.id,
        "order_id": rz_order["order_id"],
        "key_id": rz_order["key_id"],
        "plan": plan.name,
        "amount_inr": plan.price_inr,
        "currency": "INR",
        "provider": "razorpay",
    }


@router.post("/billing/webhooks/razorpay")
async def razorpay_webhook(request: Request, x_razorpay_signature: str | None = Header(default=None), db: Session = Depends(get_db)):
    raw = await request.body()
    if not settings.razorpay_webhook_secret:
        raise HTTPException(503, "Razorpay webhook secret is not configured.")
    expected = hmac.new(settings.razorpay_webhook_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()
    if not x_razorpay_signature or not hmac.compare_digest(expected, x_razorpay_signature):
        raise HTTPException(400, "Invalid Razorpay webhook signature.")

    event = json.loads(raw.decode("utf-8") or "{}")
    payload_entity = ((event.get("payload") or {}).get("payment") or {}).get("entity") or (event.get("payload") or {})
    order_id = payload_entity.get("order_id")
    payment_id = payload_entity.get("id")
    if order_id:
        pay_row = db.query(Payment).filter_by(provider_order_id=order_id).first()
        if pay_row and pay_row.status != "captured":
            pay_row.status = "captured"
            if payment_id:
                pay_row.provider_payment_id = payment_id
            plan_code = (payload_entity.get("notes") or {}).get("plan_code")
            plan = db.query(Plan).filter_by(code=plan_code).first() if plan_code else db.query(Plan).filter_by(price_inr=pay_row.amount_inr).first()
            if plan:
                sub = Subscription(user_id=pay_row.user_id, plan_id=plan.id, status="active", current_period_end=datetime.now(timezone.utc) + timedelta(days=30))
                db.add(sub)
                db.flush()
                pay_row.subscription_id = sub.id
            db.add(Invoice(payment_id=pay_row.id, invoice_number=f"INV-{secrets.token_hex(4).upper()}", amount_inr=pay_row.amount_inr))
            db.commit()
    return {"verified": True}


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


@router.post("/notifications/{notification_id}/read")
def mark_read(notification_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notification not found.")
    n.read = True
    db.commit()
    return {"id": n.id, "read": True}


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


@router.post("/support/tickets", status_code=201)
def create_support_ticket(payload: SupportTicketRequest, viewer: Profile | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    row = SupportTicket(user_id=viewer.id if viewer else None, email=payload.email, subject=payload.subject, message=payload.message)
    db.add(row)
    db.commit()
    return {"id": row.id, "status": row.status, "message": "Support ticket recorded."}
