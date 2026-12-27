"""Thread-safe WebSocket Realtime Hub for MHAstry.

Supports instant push notifications across:
- `public:marketplace`   (new verified jobs, stats changes, communities, opportunities)
- `channel:<channel_id>` (live Discord-style messages, reactions, typing, presence)
- `dm:<conversation_id>` (live direct messages, typing)
- `user:<user_id>`       (live application updates, recruiter replies, interviews, notifications)
- `org:<organization_id>`(live incoming candidate applications, pipeline updates)
- `admin:queues`         (live verification queue updates)
"""
from __future__ import annotations

import asyncio
import logging
import threading
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger("mastry.realtime")


@dataclass(eq=False)
class RealtimeConnection:
    websocket: WebSocket
    user_id: str | None = None
    user_name: str = "Guest"
    roles: set[str] = field(default_factory=set)
    topics: set[str] = field(default_factory=set)


class RealtimeHub:
    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._lock = threading.Lock()
        self._topics: dict[str, set[RealtimeConnection]] = defaultdict(set)

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def subscribe(self, conn: RealtimeConnection, topic: str) -> int:
        with self._lock:
            self._topics[topic].add(conn)
            conn.topics.add(topic)
            return len(self._topics[topic])

    def unsubscribe(self, conn: RealtimeConnection, topic: str) -> int:
        with self._lock:
            bucket = self._topics.get(topic)
            if bucket:
                bucket.discard(conn)
                if not bucket:
                    self._topics.pop(topic, None)
            conn.topics.discard(topic)
            return len(self._topics.get(topic, ()))

    def disconnect(self, conn: RealtimeConnection) -> list[tuple[str, int]]:
        affected: list[tuple[str, int]] = []
        with self._lock:
            for topic in list(conn.topics):
                bucket = self._topics.get(topic)
                if bucket:
                    bucket.discard(conn)
                    remaining = len(bucket)
                    if remaining == 0:
                        self._topics.pop(topic, None)
                    affected.append((topic, remaining))
            conn.topics.clear()
        return affected

    def presence_count(self, topic: str) -> int:
        with self._lock:
            return len(self._topics.get(topic, ()))

    def _snapshot(self, topic: str) -> list[RealtimeConnection]:
        with self._lock:
            return list(self._topics.get(topic, ()))

    async def broadcast(
        self,
        topic: str,
        event: str,
        payload: dict[str, Any] | None = None,
        *,
        exclude: RealtimeConnection | None = None,
    ) -> None:
        conns = self._snapshot(topic)
        if not conns:
            return
        envelope = {
            "topic": topic,
            "event": event,
            "payload": payload or {},
            "ts": datetime.now(timezone.utc).isoformat(),
        }
        stale: list[RealtimeConnection] = []
        for conn in conns:
            if exclude is not None and conn is exclude:
                continue
            try:
                await conn.websocket.send_json(envelope)
            except Exception:
                stale.append(conn)
        for conn in stale:
            self.disconnect(conn)

    def emit(self, topic: str, event: str, payload: dict[str, Any] | None = None) -> None:
        """Fire-and-forget emit safe to call from sync FastAPI routes or worker threads."""
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        if running is loop:
            loop.create_task(self.broadcast(topic, event, payload))
        else:
            try:
                asyncio.run_coroutine_threadsafe(self.broadcast(topic, event, payload), loop)
            except Exception as exc:  # noqa: BLE001
                logger.debug("Realtime emit skipped (%s): %s", topic, exc)

    async def emit_presence(self, topic: str, count: int) -> None:
        if topic.startswith("channel:") or topic.startswith("dm:"):
            await self.broadcast(topic, "presence", {"online_count": count})


realtime_hub = RealtimeHub()
