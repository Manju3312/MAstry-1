from __future__ import annotations

import hashlib
import hmac
import secrets
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session
from ai.tools.career_tools import prepare_mock_interview
from app.auth.dependencies import get_current_user, get_optional_user
from app.core.config import settings
from app.core.database import get_db
from app.models.entities import (
    Invoice,
    MockInterviewSession,
    Notification,
    Payment,
    Plan,
    Profile,
    Subscription,
    SupportTicket,
)
from app.schemas.payloads import MockInterviewRequest, SupportTicketRequest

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
    order_id = f"order_{secrets.token_hex(8)}"
    payment = Payment(user_id=user.id, provider="razorpay", provider_order_id=order_id, amount_inr=plan.price_inr, status="created")
    db.add(payment)
    db.commit()
    return {"payment_id": payment.id, "order_id": order_id, "plan": plan.name, "amount_inr": plan.price_inr, "currency": "INR", "provider": "razorpay"}


@router.post("/billing/webhooks/razorpay")
async def razorpay_webhook(request: Request, x_razorpay_signature: str | None = Header(default=None), db: Session = Depends(get_db)):
    raw = await request.body()
    if settings.razorpay_webhook_secret:
        expected = hmac.new(settings.razorpay_webhook_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()
        if not x_razorpay_signature or not hmac.compare_digest(expected, x_razorpay_signature):
            raise HTTPException(400, "Invalid Razorpay webhook signature.")
    return {"verified": True}


@router.get("/notifications")
def list_notifications(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Notification).filter_by(user_id=user.id).order_by(Notification.created_at.desc()).limit(100).all()
    return [{"id": n.id, "title": n.title, "body": n.body, "kind": n.kind, "read": n.read, "action_url": n.action_url, "created_at": n.created_at.isoformat()} for n in rows]


@router.post("/notifications/{notification_id}/read")
def mark_read(notification_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notification not found.")
    n.read = True
    db.commit()
    return {"id": n.id, "read": True}


@router.get("/interviews/questions")
def get_mock_questions(role: str = "AI Engineer"):
    return {"role": role, "questions": prepare_mock_interview(role)}


@router.get("/interviews/sessions")
def list_mock_sessions(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(MockInterviewSession).filter_by(user_id=user.id).order_by(MockInterviewSession.created_at.desc()).all()
    return [{"id": r.id, "target_role": r.target_role, "question": r.question, "score": r.score, "feedback": r.feedback_json, "created_at": r.created_at.isoformat()} for r in rows]


@router.post("/interviews/sessions", status_code=201)
def submit_mock_session(payload: MockInterviewRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    words = len(payload.answer.split())
    has_example = any(w in payload.answer.lower() for w in ("built", "implemented", "deployed", "metric", "improved", "reduced", "tested"))
    score = min(100, 45 + min(30, words // 3) + (20 if has_example else 0))
    feedback = {
        "clarity": "Clear structure" if words >= 35 else "Add concrete context and outcomes",
        "evidence": "Includes technical action/outcome" if has_example else "Add measurable project results",
        "word_count": words,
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
