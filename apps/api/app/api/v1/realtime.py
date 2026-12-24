"""Authenticated WebSocket Realtime endpoint (`WS /api/v1/ws`)."""
from __future__ import annotations

import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.auth.dependencies import get_active_role_names
from app.core.database import SessionLocal
from app.core.security import decode_access_token
from app.integrations.supabase_client import verify_supabase_access_token
from app.models.entities import (
    Community,
    CommunityChannel,
    CommunityMember,
    DirectConversationMember,
    OrganizationMember,
    Profile,
)
from app.services.realtime import RealtimeConnection, realtime_hub

logger = logging.getLogger("mastry.realtime.ws")

router = APIRouter(tags=["realtime"])


def _authenticate_ws_token(token: str | None) -> tuple[str | None, str, set[str]]:
    if not token:
        return None, "Guest", set()
    user_id: str | None = None
    try:
        claims = decode_access_token(token)
        sub = claims.get("sub")
        if sub:
            user_id = str(sub)
    except Exception:
        supa = verify_supabase_access_token(token)
        if supa and supa.get("id"):
            user_id = str(supa["id"])
    if not user_id:
        return None, "Guest", set()
    with SessionLocal() as db:
        prof = db.get(Profile, user_id)
        if not prof or prof.status != "active":
            return None, "Guest", set()
        roles = set(get_active_role_names(db, prof.id))
        return prof.id, prof.full_name or prof.email, roles


def _authorize_topic(conn: RealtimeConnection, topic: str) -> bool:
    if not topic or ":" not in topic:
        return False
    if topic == "public:marketplace":
        return True
    if not conn.user_id:
        return False
    prefix, ref = topic.split(":", 1)
    if not ref:
        return False
    if prefix == "user":
        return ref == conn.user_id
    if prefix == "admin":
        return ref == "queues" and ("admin" in conn.roles or "platform_admin" in conn.roles)
    with SessionLocal() as db:
        if prefix == "org":
            if "admin" in conn.roles or "platform_admin" in conn.roles:
                return True
            mem = db.query(OrganizationMember).filter_by(
                organization_id=ref, user_id=conn.user_id, status="active"
            ).first()
            return mem is not None
        if prefix == "channel":
            ch = db.get(CommunityChannel, ref)
            if not ch:
                return False
            comm = db.get(Community, ch.community_id)
            if comm and comm.visibility == "public":
                return True
            return (
                db.query(CommunityMember)
                .filter_by(community_id=ch.community_id, user_id=conn.user_id)
                .first()
                is not None
            )
        if prefix == "dm":
            return (
                db.query(DirectConversationMember)
                .filter_by(conversation_id=ref, user_id=conn.user_id)
                .first()
                is not None
            )
    return False


@router.websocket("/ws")
async def websocket_realtime(websocket: WebSocket) -> None:
    token = (
        websocket.query_params.get("token")
        or websocket.cookies.get("sb-access-token")
        or websocket.cookies.get("mastry_token")
    )
    user_id, user_name, roles = _authenticate_ws_token(token)
    await websocket.accept()

    conn = RealtimeConnection(
        websocket=websocket,
        user_id=user_id,
        user_name=user_name,
        roles=roles,
    )
    # Every visitor receives public marketplace updates automatically.
    realtime_hub.subscribe(conn, "public:marketplace")
    if user_id:
        realtime_hub.subscribe(conn, f"user:{user_id}")
    if "admin" in roles or "platform_admin" in roles:
        realtime_hub.subscribe(conn, "admin:queues")

    await websocket.send_json({
        "topic": "system",
        "event": "connected",
        "payload": {
            "authenticated": bool(user_id),
            "user_id": user_id,
            "topics": sorted(conn.topics),
        },
    })

    try:
        while True:
            data = await websocket.receive_json()
            if not isinstance(data, dict):
                continue
            action = str(data.get("action") or "").lower().strip()
            if action == "ping":
                await websocket.send_json({"topic": "system", "event": "pong", "payload": {}})
                continue
            topic = str(data.get("topic") or "").strip()
            if action == "subscribe":
                if _authorize_topic(conn, topic):
                    count = realtime_hub.subscribe(conn, topic)
                    await websocket.send_json({
                        "topic": topic,
                        "event": "subscribed",
                        "payload": {"online_count": count},
                    })
                    await realtime_hub.emit_presence(topic, count)
                else:
                    await websocket.send_json({
                        "topic": topic,
                        "event": "error",
                        "payload": {"detail": "Unauthorized topic."},
                    })
            elif action == "unsubscribe":
                count = realtime_hub.unsubscribe(conn, topic)
                await realtime_hub.emit_presence(topic, count)
            elif action == "typing":
                if conn.user_id and topic in conn.topics and (topic.startswith("channel:") or topic.startswith("dm:")):
                    await realtime_hub.broadcast(
                        topic,
                        "typing",
                        {"user_id": conn.user_id, "user_name": conn.user_name},
                        exclude=conn,
                    )
    except WebSocketDisconnect:
        pass
    except Exception as exc:  # noqa: BLE001
        logger.debug("WebSocket session ended: %s", exc)
    finally:
        affected = realtime_hub.disconnect(conn)
        for topic, count in affected:
            await realtime_hub.emit_presence(topic, count)
