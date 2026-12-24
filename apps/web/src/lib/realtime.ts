"use client";

import { useEffect, useRef, useState } from "react";
import { API_V1, getStoredToken } from "./api";
import { getSupabaseClient } from "./supabase";

export type RealtimeStatus = "connecting" | "connected" | "reconnecting" | "offline";

export interface RealtimeMessage {
  topic: string;
  event: string;
  payload: Record<string, unknown>;
  ts?: string;
}

type TopicListener = (msg: RealtimeMessage) => void;
type StatusListener = (status: RealtimeStatus) => void;

function buildWsUrl(token: string | null): string {
  const wsBase = API_V1.replace(/^http/i, (m) => (m.toLowerCase() === "https" ? "wss" : "ws"));
  const qs = token ? `?token=${encodeURIComponent(token)}` : "";
  return `${wsBase}/ws${qs}`;
}

class MastryRealtimeClient {
  private ws: WebSocket | null = null;
  private status: RealtimeStatus = "offline";
  private currentToken: string | null | undefined = undefined;
  private listeners = new Map<string, Set<TopicListener>>();
  private statusListeners = new Set<StatusListener>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private attempts = 0;

  private setStatus(next: RealtimeStatus) {
    this.status = next;
    for (const cb of this.statusListeners) {
      cb(next);
    }
  }

  getStatus(): RealtimeStatus {
    return this.status;
  }

  onStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  connect(forceTokenReconnect = false) {
    if (typeof window === "undefined") return;
    const token = getStoredToken();
    if (
      !forceTokenReconnect &&
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) &&
      this.currentToken === token
    ) {
      return;
    }
    this.closeSocketOnly();
    this.currentToken = token;
    this.setStatus(this.attempts > 0 ? "reconnecting" : "connecting");

    try {
      const ws = new WebSocket(buildWsUrl(token));
      this.ws = ws;

      ws.onopen = () => {
        this.attempts = 0;
        this.setStatus("connected");
        // Re-subscribe all active topics upon connect/reconnect.
        for (const topic of this.listeners.keys()) {
          if (topic !== "public:marketplace") {
            this.rawSend({ action: "subscribe", topic });
          }
        }
        this.startPing();
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as RealtimeMessage;
          if (!msg || typeof msg.topic !== "string" || msg.event === "pong") return;
          const bucket = this.listeners.get(msg.topic);
          if (bucket) {
            for (const cb of bucket) {
              cb(msg);
            }
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        // Silently handle WebSocket errors - reconnection is handled in onclose
      };

      ws.onclose = () => {
        this.stopPing();
        this.ws = null;
        if (this.listeners.size > 0) {
          this.scheduleReconnect();
        } else {
          this.setStatus("offline");
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private rawSend(obj: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      this.rawSend({ action: "ping" });
    }, 25000);
  }

  private stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.attempts += 1;
    const delay = Math.min(1000 * 2 ** Math.min(this.attempts, 4), 15000);
    this.setStatus("reconnecting");
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.listeners.size > 0) {
        this.connect(true);
      }
    }, delay);
  }

  private closeSocketOnly() {
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // noop
      }
      this.ws = null;
    }
  }

  subscribe(topic: string, cb: TopicListener): () => void {
    let bucket = this.listeners.get(topic);
    const isNewTopic = !bucket;
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(topic, bucket);
    }
    bucket.add(cb);

    const token = getStoredToken();
    if (!this.ws || this.currentToken !== token) {
      this.connect(this.currentToken !== token);
    } else if (isNewTopic && topic !== "public:marketplace") {
      this.rawSend({ action: "subscribe", topic });
    }

    return () => {
      const set = this.listeners.get(topic);
      if (set) {
        set.delete(cb);
        if (set.size === 0) {
          this.listeners.delete(topic);
          if (topic !== "public:marketplace") {
            this.rawSend({ action: "unsubscribe", topic });
          }
        }
      }
    };
  }

  sendTyping(topic: string) {
    this.rawSend({ action: "typing", topic });
  }

  refreshAuth() {
    if (this.listeners.size > 0) {
      this.connect(true);
    }
  }
}

export const realtimeClient = new MastryRealtimeClient();

export function useRealtimeStatus(): RealtimeStatus {
  const [status, setStatus] = useState<RealtimeStatus>("offline");
  useEffect(() => realtimeClient.onStatus(setStatus), []);
  return status;
}

export function useRealtimeTopics(
  topics: string[],
  onMessage: (msg: RealtimeMessage) => void
) {
  const cbRef = useRef(onMessage);
  useEffect(() => {
    cbRef.current = onMessage;
  });
  const key = topics.filter(Boolean).sort().join("|");
  useEffect(() => {
    if (!key) return;
    const handler: TopicListener = (msg) => cbRef.current(msg);
    const unsubs = key.split("|").map((topic) => realtimeClient.subscribe(topic, handler));
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [key]);
}

/**
 * Subscribe to Supabase Realtime Postgres Changes on public catalog tables
 * (`jobs`, `opportunities`, `communities`, `community_channels`).
 */
export function useSupabaseTableChanges(
  tables: Array<"jobs" | "opportunities" | "communities" | "community_channels">,
  onChange: () => void
) {
  const cbRef = useRef(onChange);
  useEffect(() => {
    cbRef.current = onChange;
  });
  const key = tables.slice().sort().join("|");
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !key) return;
    const channelName = `mastry-live-${key.replace(/\|/g, "-")}-${Math.random().toString(36).slice(2, 7)}`;
    let ch = supabase.channel(channelName);
    for (const table of key.split("|")) {
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          cbRef.current();
        }
      );
    }
    ch.subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [key]);
}
