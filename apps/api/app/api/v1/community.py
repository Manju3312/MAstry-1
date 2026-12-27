from __future__ import annotations

import secrets
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, get_optional_user
from app.core.database import get_db
from app.models.entities import (
    Community,
    CommunityChannel,
    CommunityEvent,
    CommunityMember,
    DirectConversation,
    DirectConversationMember,
    Message,
    MessageReaction,
    ModerationReport,
    Profile,
)
from app.schemas.payloads import ChannelCreateRequest, CommunityCreateRequest, CommunityEventCreateRequest, MessageCreateRequest
from app.services.realtime import realtime_hub

router = APIRouter(tags=["community"])


@router.get("/communities")
def list_communities(viewer: Profile | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    rows = db.query(Community).order_by(Community.created_at.desc()).all()
    out = []
    for c in rows:
        is_member = bool(viewer and db.query(CommunityMember).filter_by(community_id=c.id, user_id=viewer.id).first())
        if c.visibility != "public" and not is_member:
            continue
        channels = db.query(CommunityChannel).filter_by(community_id=c.id).all()
        members_count = db.query(CommunityMember).filter_by(community_id=c.id).count()
        out.append({
            "id": c.id,
            "name": c.name,
            "slug": c.slug,
            "description": c.description,
            "category": c.category,
            "visibility": c.visibility,
            "members_count": members_count,
            "is_member": is_member,
            "channels": [{"id": ch.id, "name": ch.name, "slug": ch.slug, "channel_type": ch.channel_type} for ch in channels],
        })
    return out


@router.post("/communities", status_code=201)
def create_community(payload: CommunityCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    slug = f"{payload.name.lower().replace(' ', '-')[:40]}-{secrets.token_hex(2)}"
    c = Community(
        name=payload.name.strip(),
        slug=slug,
        description=payload.description,
        category=payload.category,
        visibility=payload.visibility if payload.visibility in {"public", "private", "college"} else "public",
        created_by=user.id,
    )
    db.add(c)
    db.flush()
    # A PostgreSQL AFTER INSERT trigger can create the owner membership.
    # Reuse it when present; create it here for SQLite/local databases.
    owner_membership = db.query(CommunityMember).filter_by(
        community_id=c.id,
        user_id=user.id,
    ).first()
    if owner_membership:
        owner_membership.role_name = "owner"
    else:
        db.add(CommunityMember(community_id=c.id, user_id=user.id, role_name="owner"))
    ch = CommunityChannel(community_id=c.id, name="general", slug="general", channel_type="text", description="General discussion")
    db.add(ch)
    db.commit()
    if c.visibility == "public":
        realtime_hub.emit("public:marketplace", "community.created", {"id": c.id, "name": c.name, "slug": c.slug})
    return {"id": c.id, "name": c.name, "slug": c.slug, "default_channel": ch.slug}


@router.post("/communities/{community_id}/join")
def join_community(community_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.get(Community, community_id)
    if not c:
        raise HTTPException(404, "Community not found.")
    if c.visibility == "private":
        raise HTTPException(403, "Private communities require an invitation.")
    existing = db.query(CommunityMember).filter_by(community_id=c.id, user_id=user.id).first()
    if not existing:
        db.add(CommunityMember(community_id=c.id, user_id=user.id, role_name="member"))
        db.commit()
    return {"joined": True, "community_id": c.id}


@router.post("/communities/{community_id}/leave")
def leave_community(community_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    m = db.query(CommunityMember).filter_by(community_id=community_id, user_id=user.id).first()
    if m:
        db.delete(m)
        db.commit()
    return {"left": True}


def _profile_name(db: Session, user_id: str, default: str = "Member") -> str:
    prof = db.get(Profile, user_id)
    return prof.full_name if prof else default


@router.get("/communities/{community_id}")
def get_community(community_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Community).filter((Community.id == community_id) | (Community.slug == community_id)).first()
    if not c:
        raise HTTPException(404, "Community not found.")
    member = db.query(CommunityMember).filter_by(community_id=c.id, user_id=user.id).first()
    if c.visibility != "public" and not member:
        raise HTTPException(403, "Join or obtain access to this private community first.")
    channels = db.query(CommunityChannel).filter_by(community_id=c.id).all()
    members = db.query(CommunityMember).filter_by(community_id=c.id).all()
    events = db.query(CommunityEvent).filter_by(community_id=c.id).all()
    return {
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "description": c.description,
        "category": c.category,
        "visibility": c.visibility,
        "is_member": member is not None,
        "channels": [{"id": ch.id, "name": ch.name, "slug": ch.slug, "channel_type": ch.channel_type, "description": ch.description} for ch in channels],
        "members": [{"user_id": m.user_id, "role_name": m.role_name, "full_name": _profile_name(db, m.user_id)} for m in members],
        "events": [{"id": e.id, "title": e.title, "description": e.description, "starts_at": e.starts_at.isoformat(), "location": e.location} for e in events],
    }


def _sender_role_label(db: Session, user_id: str) -> str:
    from app.auth.dependencies import get_active_role_names
    roles = set(get_active_role_names(db, user_id))
    if "admin" in roles or "platform_admin" in roles:
        return "Admin"
    if "recruiter" in roles or "employer_admin" in roles:
        return "Recruiter"
    return "Student"


@router.get("/channels/{channel_id}/messages")
def list_channel_messages(channel_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    ch = db.get(CommunityChannel, channel_id)
    if not ch:
        raise HTTPException(404, "Channel not found.")
    comm = db.get(Community, ch.community_id)
    member = db.query(CommunityMember).filter_by(community_id=ch.community_id, user_id=user.id).first()
    if comm and comm.visibility != "public" and not member:
        raise HTTPException(403, "Private channel access denied.")

    msgs = db.query(Message).filter_by(channel_id=channel_id).order_by(Message.created_at.asc()).limit(100).all()
    out = []
    for m in msgs:
        sender = db.get(Profile, m.sender_id)
        reactions = db.query(MessageReaction).filter_by(message_id=m.id).all()
        reaction_counts: dict[str, int] = {}
        my_reactions: list[str] = []
        for r in reactions:
            reaction_counts[r.emoji] = reaction_counts.get(r.emoji, 0) + 1
            if r.user_id == user.id and r.emoji not in my_reactions:
                my_reactions.append(r.emoji)
        out.append({
            "id": m.id,
            "sender_id": m.sender_id,
            "sender_name": sender.full_name if sender else "Member",
            "sender_email": sender.email if sender else "",
            "sender_role": _sender_role_label(db, m.sender_id),
            "body": m.body,
            "parent_message_id": m.parent_message_id,
            "reactions": len(reactions),
            "reaction_counts": reaction_counts,
            "my_reactions": my_reactions,
            "created_at": m.created_at.isoformat(),
        })
    return out


@router.post("/channels/{channel_id}/messages", status_code=201)
def post_channel_message(channel_id: str, payload: MessageCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    ch = db.get(CommunityChannel, channel_id)
    if not ch:
        raise HTTPException(404, "Channel not found.")
    comm = db.get(Community, ch.community_id)
    member = db.query(CommunityMember).filter_by(community_id=ch.community_id, user_id=user.id).first()
    if comm and comm.visibility != "public" and not member:
        raise HTTPException(403, "Private channel access denied.")
    if not member:
        db.add(CommunityMember(community_id=ch.community_id, user_id=user.id, role_name="member"))
    msg = Message(channel_id=channel_id, sender_id=user.id, body=payload.body.strip(), parent_message_id=payload.parent_message_id)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    out_msg = {
        "id": msg.id,
        "sender_id": user.id,
        "sender_name": user.full_name,
        "sender_email": user.email,
        "sender_role": _sender_role_label(db, user.id),
        "body": msg.body,
        "parent_message_id": msg.parent_message_id,
        "reactions": 0,
        "reaction_counts": {},
        "my_reactions": [],
        "created_at": msg.created_at.isoformat(),
    }
    # Broadcast to all users subscribed to this channel
    realtime_hub.emit(f"channel:{channel_id}", "message.created", out_msg)
    return out_msg


@router.post("/messages/{message_id}/react")
def react_message(message_id: str, emoji: str = "👍", user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    msg_row = db.get(Message, message_id)
    if not msg_row:
        raise HTTPException(404, "Message not found.")
    if msg_row.channel_id:
        ch = db.get(CommunityChannel, msg_row.channel_id)
        comm = db.get(Community, ch.community_id) if ch else None
        if comm and comm.visibility != "public":
            if not db.query(CommunityMember).filter_by(community_id=comm.id, user_id=user.id).first():
                raise HTTPException(403, "Private channel access denied.")
    elif msg_row.conversation_id:
        if not db.query(DirectConversationMember).filter_by(conversation_id=msg_row.conversation_id, user_id=user.id).first():
            raise HTTPException(403, "Conversation access denied.")

    existing = db.query(MessageReaction).filter_by(message_id=message_id, user_id=user.id, emoji=emoji).first()
    if existing:
        db.delete(existing)
    else:
        db.add(MessageReaction(message_id=message_id, user_id=user.id, emoji=emoji))
    db.commit()
    if msg_row.channel_id:
        all_r = db.query(MessageReaction).filter_by(message_id=message_id).all()
        counts: dict[str, int] = {}
        for r in all_r:
            counts[r.emoji] = counts.get(r.emoji, 0) + 1
        realtime_hub.emit(
            f"channel:{msg_row.channel_id}",
            "message.reacted",
            {"message_id": message_id, "reaction_counts": counts, "total": len(all_r)},
        )
    return {"ok": True}


@router.patch("/messages/{message_id}")
def update_message(
    message_id: str,
    payload: MessageCreateRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg_row = db.get(Message, message_id)
    if not msg_row:
        raise HTTPException(404, "Message not found.")
    if msg_row.sender_id != user.id:
        raise HTTPException(403, "You can only edit your own messages.")
    clean = payload.body.strip()
    if not clean:
        raise HTTPException(422, "Message body cannot be empty.")
    msg_row.body = clean
    db.commit()
    db.refresh(msg_row)
    out = {"id": msg_row.id, "body": msg_row.body, "sender_id": msg_row.sender_id}
    if msg_row.channel_id:
        realtime_hub.emit(f"channel:{msg_row.channel_id}", "message.updated", out)
    elif msg_row.conversation_id:
        realtime_hub.emit(f"dm:{msg_row.conversation_id}", "dm.updated", out)
    return out


@router.delete("/messages/{message_id}")
def delete_message(
    message_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg_row = db.get(Message, message_id)
    if not msg_row:
        raise HTTPException(404, "Message not found.")
    can_delete = msg_row.sender_id == user.id
    if not can_delete and msg_row.channel_id:
        ch = db.get(CommunityChannel, msg_row.channel_id)
        if ch:
            mem = db.query(CommunityMember).filter_by(community_id=ch.community_id, user_id=user.id).first()
            if mem and mem.role_name in {"owner", "admin", "moderator"}:
                can_delete = True
    if not can_delete:
        raise HTTPException(403, "You can only delete your own messages.")
    ch_id = msg_row.channel_id
    conv_id = msg_row.conversation_id
    db.query(MessageReaction).filter_by(message_id=msg_row.id).delete()
    db.delete(msg_row)
    db.commit()
    if ch_id:
        realtime_hub.emit(f"channel:{ch_id}", "message.deleted", {"id": message_id})
    elif conv_id:
        realtime_hub.emit(f"dm:{conv_id}", "dm.deleted", {"id": message_id})
    return {"deleted": True, "id": message_id}


@router.get("/messages/conversations")
def list_conversations(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    memberships = db.query(DirectConversationMember).filter_by(user_id=user.id).all()
    out = []
    for m in memberships:
        others = db.query(DirectConversationMember).filter(DirectConversationMember.conversation_id == m.conversation_id, DirectConversationMember.user_id != user.id).all()
        names = [prof.full_name for o in others if (prof := db.get(Profile, o.user_id))]
        out.append({"id": m.conversation_id, "participants": names or ["Direct Chat"]})
    return out


@router.post("/messages/conversations", status_code=201)
def start_conversation(recipient_email: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    other = db.query(Profile).filter_by(email=recipient_email.lower().strip()).first()
    if not other:
        raise HTTPException(404, "Recipient user not found.")
    if other.id == user.id:
        raise HTTPException(422, "You cannot start a direct conversation with yourself.")
    my_conv_ids = {m.conversation_id for m in db.query(DirectConversationMember).filter_by(user_id=user.id).all()}
    if my_conv_ids:
        shared = (
            db.query(DirectConversationMember)
            .filter(
                DirectConversationMember.conversation_id.in_(my_conv_ids),
                DirectConversationMember.user_id == other.id,
            )
            .first()
        )
        if shared:
            return {"id": shared.conversation_id, "recipient": other.full_name}
    conv = DirectConversation()
    db.add(conv)
    db.flush()
    db.add(DirectConversationMember(conversation_id=conv.id, user_id=user.id))
    db.add(DirectConversationMember(conversation_id=conv.id, user_id=other.id))
    db.commit()
    return {"id": conv.id, "recipient": other.full_name}


@router.get("/messages/conversations/{conversation_id}")
def get_conversation_messages(conversation_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.query(DirectConversationMember).filter_by(conversation_id=conversation_id, user_id=user.id).first():
        raise HTTPException(403, "Conversation access denied.")
    msgs = db.query(Message).filter_by(conversation_id=conversation_id).order_by(Message.created_at.asc()).all()
    return [{"id": m.id, "sender_id": m.sender_id, "sender_name": _profile_name(db, m.sender_id, "User"), "body": m.body, "created_at": m.created_at.isoformat()} for m in msgs]


@router.post("/messages/conversations/{conversation_id}", status_code=201)
def send_conversation_message(conversation_id: str, payload: MessageCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.query(DirectConversationMember).filter_by(conversation_id=conversation_id, user_id=user.id).first():
        raise HTTPException(403, "Conversation access denied.")
    msg = Message(conversation_id=conversation_id, sender_id=user.id, body=payload.body.strip())
    db.add(msg)
    db.commit()
    db.refresh(msg)
    out_dm = {
        "id": msg.id,
        "sender_id": user.id,
        "sender_name": user.full_name,
        "body": msg.body,
        "created_at": msg.created_at.isoformat(),
    }
    # Broadcast to the DM topic for all participants
    realtime_hub.emit(f"dm:{conversation_id}", "dm.created", out_dm)
    # Also notify recipients individually
    for m in db.query(DirectConversationMember).filter_by(conversation_id=conversation_id).all():
        if m.user_id != user.id:
            realtime_hub.emit(f"user:{m.user_id}", "dm.received", {"conversation_id": conversation_id, "sender_name": user.full_name})
    return out_dm


@router.post("/communities/report", status_code=201)
def report_content(target_type: str, target_id: str, reason: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    r = ModerationReport(reporter_id=user.id, target_type=target_type, target_id=target_id, reason=reason)
    db.add(r)
    db.commit()
    return {"id": r.id, "status": r.status}


@router.post("/communities/{community_id}/channels", status_code=201)
def create_community_channel(community_id: str, payload: ChannelCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Community).filter((Community.id == community_id) | (Community.slug == community_id)).first()
    if not c:
        raise HTTPException(404, "Community not found.")
    m = db.query(CommunityMember).filter_by(community_id=c.id, user_id=user.id).first()
    if not m or m.role_name not in {"owner", "admin", "moderator"}:
        raise HTTPException(403, "Only community owners or moderators can create channels.")
    slug = payload.name.lower().strip().replace(" ", "-")[:40]
    ch = CommunityChannel(community_id=c.id, name=payload.name.strip(), slug=slug, channel_type=payload.channel_type, description=payload.description)
    db.add(ch)
    db.commit()
    out_ch = {"id": ch.id, "name": ch.name, "slug": ch.slug, "channel_type": ch.channel_type, "description": ch.description}
    if c.visibility == "public":
        realtime_hub.emit("public:marketplace", "channel.created", {"community_id": c.id, "channel": out_ch})
    return out_ch


@router.post("/communities/{community_id}/events", status_code=201)
def create_community_event(community_id: str, payload: CommunityEventCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Community).filter((Community.id == community_id) | (Community.slug == community_id)).first()
    if not c:
        raise HTTPException(404, "Community not found.")
    m = db.query(CommunityMember).filter_by(community_id=c.id, user_id=user.id).first()
    if not m:
        raise HTTPException(403, "Join the community to host an event.")
    dt = datetime.fromisoformat(payload.starts_at.replace("Z", "+00:00"))
    ev = CommunityEvent(community_id=c.id, title=payload.title.strip(), description=payload.description, starts_at=dt, location=payload.location, created_by=user.id)
    db.add(ev)
    db.commit()
    return {"id": ev.id, "title": ev.title, "starts_at": ev.starts_at.isoformat()}
