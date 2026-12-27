"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Hash,
  Megaphone,
  MessageCircle,
  Plus,
  Reply,
  Send,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import {
  apiFetch,
  type CommunityChannel,
  type CommunityMessage,
  type CommunitySummary,
  type DirectConversationItem,
} from "@/lib/api";
import {
  realtimeClient,
  useRealtimeStatus,
  useRealtimeTopics,
  useSupabaseTableChanges,
} from "@/lib/realtime";

interface CommunityDetail {
  id: string;
  name: string;
  description?: string | null;
  is_member: boolean;
  channels: CommunityChannel[];
  members: Array<{ user_id: string; role_name: string; full_name: string }>;
  events: Array<{
    id: string;
    title: string;
    description?: string | null;
    starts_at: string;
    location?: string | null;
  }>;
}

interface DMMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  created_at: string;
}

const REACTION_EMOJIS = ["👍", "🔥", "🎯", "👏"];

export default function CommunityPage() {
  const { user, loading: authLoading } = useAuth();
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [activeCommunityId, setActiveCommunityId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CommunityDetail | null>(null);
  const [activeChannel, setActiveChannel] = useState<CommunityChannel | null>(null);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [replyTo, setReplyTo] = useState<CommunityMessage | null>(null);
  const [msgText, setMsgText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  // Create server / channel modals
  const [showNewServer, setShowNewServer] = useState(false);
  const [newServerName, setNewServerName] = useState("");
  const [newServerDesc, setNewServerDesc] = useState("");
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");

  // Direct Messages mode inside Discord shell
  const [dmMode, setDmMode] = useState(false);
  const [dmList, setDmList] = useState<DirectConversationItem[]>([]);
  const [activeDmId, setActiveDmId] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<DMMessage[]>([]);
  const [dmRecipientEmail, setDmRecipientEmail] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rtStatus = useRealtimeStatus();
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [typingName, setTypingName] = useState<string>("");
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadMessages = useCallback(async (channelId: string) => {
    try {
      const list = await apiFetch<CommunityMessage[]>(`/channels/${channelId}/messages`);
      setMessages(list);
    } catch {
      // ignore polling hiccups
    }
  }, []);

  const loadCommunityDetail = useCallback(async (commId: string) => {
    try {
      const d = await apiFetch<CommunityDetail>(`/communities/${commId}`);
      setDetail(d);
      if (d.channels.length > 0) {
        const ch = d.channels[0];
        setActiveChannel(ch);
        await loadMessages(ch.id);
      } else {
        setActiveChannel(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load community.");
    }
  }, [loadMessages]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const list = await apiFetch<CommunitySummary[]>("/communities", { skipAuth: !user });
        if (!active) return;
        setCommunities(list);
        if (list.length > 0 && user) {
          setActiveCommunityId(list[0].id);
          const d = await apiFetch<CommunityDetail>(`/communities/${list[0].id}`);
          if (!active) return;
          setDetail(d);
          if (d.channels.length > 0) {
            setActiveChannel(d.channels[0]);
            const msgs = await apiFetch<CommunityMessage[]>(`/channels/${d.channels[0].id}/messages`);
            if (active) setMessages(msgs);
          }
        }
        if (user) {
          const dms = await apiFetch<DirectConversationItem[]>("/messages/conversations").catch(() => []);
          if (active) setDmList(dms);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load communities.");
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user]);

  // Live WebSocket subscriptions: zero polling!
  const activeTopic = user
    ? dmMode && activeDmId
      ? `dm:${activeDmId}`
      : !dmMode && activeChannel
        ? `channel:${activeChannel.id}`
        : ""
    : "";

  const liveTopics = [
    "public:marketplace",
    user ? `user:${user.id}` : "",
    activeTopic,
  ].filter(Boolean);

  useRealtimeTopics(liveTopics, (msg) => {
    if (msg.event === "presence" && msg.topic === activeTopic) {
      const cnt = Number(msg.payload?.online_count || 1);
      setOnlineCount(cnt);
    } else if (msg.event === "subscribed" && msg.topic === activeTopic) {
      const cnt = Number(msg.payload?.online_count || 1);
      setOnlineCount(cnt);
    } else if (msg.event === "typing" && msg.topic === activeTopic) {
      const name = String(msg.payload?.user_name || "Someone");
      if (msg.payload?.user_id !== user?.id) {
        setTypingName(name);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => setTypingName(""), 3000);
      }
    } else if (msg.event === "message.created" && msg.topic === activeTopic && !dmMode) {
      const incoming = msg.payload as unknown as CommunityMessage;
      if (incoming?.id && !incoming.id.startsWith("temp-")) {
        setMessages((prev) => {
          // Remove temp message if exists, then add real message
          const hasTemp = prev.some((x) => x.id.startsWith("temp-"));
          const filtered = hasTemp ? prev.filter((x) => !x.id.startsWith("temp-")) : prev;
          return filtered.some((x) => x.id === incoming.id) ? filtered : [...filtered, incoming];
        });
        setTypingName("");
      }
    } else if (msg.event === "message.reacted" && msg.topic === activeTopic && !dmMode) {
      const messageId = String(msg.payload?.message_id || "");
      const counts = (msg.payload?.reaction_counts || {}) as Record<string, number>;
      const total = Number(msg.payload?.total || 0);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reaction_counts: counts, reactions: total } : m))
      );
    } else if (msg.event === "dm.created" && msg.topic === activeTopic && dmMode) {
      const incoming = msg.payload as unknown as DMMessage;
      if (incoming?.id && !incoming.id.startsWith("temp-")) {
        setDmMessages((prev) => {
          const hasTemp = prev.some((x) => x.id.startsWith("temp-"));
          const filtered = hasTemp ? prev.filter((x) => !x.id.startsWith("temp-")) : prev;
          return filtered.some((x) => x.id === incoming.id) ? filtered : [...filtered, incoming];
        });
        setTypingName("");
      }
    } else if (msg.event === "dm.received" && user) {
      void apiFetch<DirectConversationItem[]>("/messages/conversations")
        .then(setDmList)
        .catch(() => {});
    } else if (msg.event === "community.created" || msg.event === "channel.created") {
      void apiFetch<CommunitySummary[]>("/communities", { skipAuth: !user })
        .then(setCommunities)
        .catch(() => {});
      if (msg.event === "channel.created" && msg.payload?.community_id === activeCommunityId && activeCommunityId) {
        const incomingCh = msg.payload?.channel as CommunityChannel | undefined;
        if (incomingCh?.id) {
          setDetail((prev) =>
            prev
              ? {
                  ...prev,
                  channels: prev.channels.some((c) => c.id === incomingCh.id)
                    ? prev.channels
                    : [...prev.channels, incomingCh],
                }
              : prev
          );
        }
      }
    }
  });

  useSupabaseTableChanges(["communities", "community_channels"], () => {
    void apiFetch<CommunitySummary[]>("/communities", { skipAuth: !user })
      .then(setCommunities)
      .catch(() => {});
    if (activeCommunityId) {
      void apiFetch<CommunityDetail>(`/communities/${activeCommunityId}`)
        .then(setDetail)
        .catch(() => {});
    }
  });

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, dmMessages]);

  async function selectCommunity(commId: string) {
    setDmMode(false);
    setActiveCommunityId(commId);
    await loadCommunityDetail(commId);
  }

  async function selectChannel(ch: CommunityChannel) {
    setDmMode(false);
    setActiveChannel(ch);
    setReplyTo(null);
    await loadMessages(ch.id);
  }

  async function joinCurrent() {
    if (!activeCommunityId) return;
    try {
      await apiFetch(`/communities/${activeCommunityId}/join`, { method: "POST" });
      await loadCommunityDetail(activeCommunityId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join community.");
    }
  }

  async function sendChannelMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!msgText.trim() || !activeChannel || sending || !user) return;
    setError("");
    setSending(true);
    const tempId = `temp-${Date.now()}`;
    const newMessage: CommunityMessage = {
      id: tempId,
      sender_id: user.id,
      sender_name: user.full_name,
      sender_email: user.email,
      sender_role: user.active_roles?.includes("recruiter") ? "Recruiter" : "Student",
      body: msgText.trim(),
      parent_message_id: replyTo?.id || null,
      reactions: 0,
      reaction_counts: {},
      my_reactions: [],
      created_at: new Date().toISOString(),
    };
    // Optimistic UI update
    setMessages((prev) => [...prev, newMessage]);
    setMsgText("");
    setReplyTo(null);
    try {
      const response = await apiFetch<CommunityMessage>(`/channels/${activeChannel.id}/messages`, {
        method: "POST",
        body: JSON.stringify({
          body: newMessage.body,
          parent_message_id: newMessage.parent_message_id,
        }),
      });
      // Replace temp message with real one
      setMessages((prev) => prev.map((m) => (m.id === tempId ? response : m)));
    } catch (err) {
      // Remove temp message on error
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!activeChannel) return;
    try {
      await apiFetch(`/messages/${messageId}/react?emoji=${encodeURIComponent(emoji)}`, {
        method: "POST",
      });
      await loadMessages(activeChannel.id);
    } catch {
      // ignore
    }
  }

  async function createServer(e: React.FormEvent) {
    e.preventDefault();
    if (!newServerName.trim()) return;
    try {
      const created = await apiFetch<{ id: string }>("/communities", {
        method: "POST",
        body: JSON.stringify({
          name: newServerName.trim(),
          description: newServerDesc.trim() || null,
          category: "Careers",
          visibility: "public",
        }),
      });
      setNewServerName("");
      setNewServerDesc("");
      setShowNewServer(false);
      const list = await apiFetch<CommunitySummary[]>("/communities");
      setCommunities(list);
      await selectCommunity(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create server.");
    }
  }

  async function createChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCommunityId || !newChannelName.trim()) return;
    try {
      const ch = await apiFetch<CommunityChannel>(`/communities/${activeCommunityId}/channels`, {
        method: "POST",
        body: JSON.stringify({ name: newChannelName.trim(), channel_type: "text" }),
      });
      setNewChannelName("");
      setShowNewChannel(false);
      await loadCommunityDetail(activeCommunityId);
      setActiveChannel(ch);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Only server owners can add channels.");
    }
  }

  async function openDm(convId: string) {
    setDmMode(true);
    setActiveDmId(convId);
    try {
      const msgs = await apiFetch<DMMessage[]>(`/messages/conversations/${convId}`);
      setDmMessages(msgs);
    } catch {
      setDmMessages([]);
    }
  }

  async function startDmWithEmail(email: string) {
    if (!email.trim()) return;
    setError("");
    try {
      const res = await apiFetch<{ id: string }>(
        `/messages/conversations?recipient_email=${encodeURIComponent(email.trim())}`,
        { method: "POST" }
      );
      setDmRecipientEmail("");
      const dms = await apiFetch<DirectConversationItem[]>("/messages/conversations");
      setDmList(dms);
      await openDm(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start direct message.");
    }
  }

  async function startDm(e: React.FormEvent) {
    e.preventDefault();
    await startDmWithEmail(dmRecipientEmail);
  }

  async function sendDm(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDmId || !msgText.trim() || sending || !user) return;
    setSending(true);
    const tempId = `temp-${Date.now()}`;
    const newMessage: DMMessage = {
      id: tempId,
      sender_id: user.id,
      sender_name: user.full_name,
      body: msgText.trim(),
      created_at: new Date().toISOString(),
    };
    // Optimistic UI update
    setDmMessages((prev) => [...prev, newMessage]);
    setMsgText("");
    try {
      const response = await apiFetch<DMMessage>(`/messages/conversations/${activeDmId}`, {
        method: "POST",
        body: JSON.stringify({ body: newMessage.body }),
      });
      // Replace temp message with real one
      setDmMessages((prev) => prev.map((m) => (m.id === tempId ? response : m)));
    } catch (err) {
      // Remove temp message on error
      setDmMessages((prev) => prev.filter((m) => m.id !== tempId));
      setError(err instanceof Error ? err.message : "Failed to send DM.");
    } finally {
      setSending(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="h-[580px] animate-pulse rounded-3xl bg-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-10 shadow-sm">
          <MessageCircle className="mx-auto h-10 w-10 text-[#075BCC]" />
          <h1 className="mt-4 text-3xl font-extrabold text-[#061A48]">
            MHAstry Professional Community
          </h1>
          <p className="mt-2 text-sm text-[#5A6B8C]">
            Connect live with Students, Employees, and Recruiters across channels like{" "}
            <strong>#job-openings</strong>, <strong>#resume-reviews</strong>,{" "}
            <strong>#interview-prep</strong>, and Direct Messages.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/login?next=/community"
              className="mastry-ribbon-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white"
            >
              Sign in to Join Community
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-5 py-2.5 text-sm font-bold text-[#061A48]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const msgMap = new Map(messages.map((m) => [m.id, m]));
  const isOwnerOrMod = Boolean(
    detail?.members.some(
      (m) => m.user_id === user.id && ["owner", "admin", "moderator"].includes(m.role_name)
    )
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      <div className="flex h-[calc(100vh-10.5rem)] min-h-[580px] overflow-hidden rounded-3xl border border-[#DCE6F5] bg-white shadow-sm">
        {/* 1. Discord Server Rail */}
        <aside className="flex w-18 shrink-0 flex-col items-center gap-3 bg-[#061A48] py-4 text-white">
          <button
            type="button"
            onClick={() => setDmMode(true)}
            title="Direct Messages"
            className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
              dmMode ? "bg-[#079BEA] text-white" : "bg-white/10 text-white/80 hover:bg-[#075BCC]"
            }`}
          >
            <MessageCircle className="h-5 w-5" />
          </button>

          <div className="h-px w-8 bg-white/15" />

          <div className="flex flex-1 flex-col items-center gap-2.5 overflow-y-auto">
            {communities.map((c) => {
              const active = !dmMode && activeCommunityId === c.id;
              const initials = c.name
                .split(" ")
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() || "")
                .join("");
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void selectCommunity(c.id)}
                  title={c.name}
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xs font-extrabold transition ${
                    active
                      ? "bg-[#075BCC] text-white ring-2 ring-[#079BEA]"
                      : "bg-white/10 text-white/85 hover:rounded-xl hover:bg-[#075BCC]"
                  }`}
                >
                  {initials}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowNewServer((s) => !s)}
              title="Create Community Server"
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-dashed border-white/30 text-white/80 hover:border-white hover:text-white"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </aside>

        {/* 2. Channel / DM Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[#DCE6F5] bg-[#F4F8FF] md:flex">
          {dmMode ? (
            <div className="flex flex-1 flex-col p-4">
              <h2 className="text-sm font-extrabold text-[#061A48]">Direct Messages</h2>
              <form onSubmit={startDm} className="mt-3 space-y-2">
                <input
                  type="email"
                  required
                  value={dmRecipientEmail}
                  onChange={(e) => setDmRecipientEmail(e.target.value)}
                  placeholder="User or recruiter email"
                  className="w-full rounded-xl border border-[#DCE6F5] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#075BCC]"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#061A48] py-1.5 text-xs font-bold text-white hover:bg-[#075BCC]"
                >
                  Start DM
                </button>
              </form>
              <div className="mt-4 flex-1 space-y-1 overflow-y-auto">
                {dmList.length === 0 ? (
                  <p className="text-xs text-[#5A6B8C]">No DMs yet. Enter a user email above.</p>
                ) : (
                  dmList.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => void openDm(d.id)}
                      className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                        activeDmId === d.id
                          ? "bg-[#EFF7FF] font-bold text-[#075BCC]"
                          : "text-[#2C3B59] hover:bg-white"
                      }`}
                    >
                      {d.participants.join(", ")}
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="border-b border-[#DCE6F5] p-4">
                <h2 className="truncate text-sm font-extrabold text-[#061A48]">
                  {detail?.name || "Select a Server"}
                </h2>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[#5A6B8C]">
                  {detail?.description || "Students & Recruiters live space"}
                </p>
                {detail && !detail.is_member && (
                  <button
                    type="button"
                    onClick={() => void joinCurrent()}
                    className="mastry-ribbon-gradient mt-2.5 w-full rounded-xl py-1.5 text-xs font-bold text-white"
                  >
                    Join Server
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                <div>
                  <div className="flex items-center justify-between px-2 text-[11px] font-bold uppercase tracking-wider text-[#5A6B8C]">
                    <span>Channels</span>
                    {isOwnerOrMod && (
                      <button
                        type="button"
                        onClick={() => setShowNewChannel((v) => !v)}
                        title="Add Channel"
                        className="hover:text-[#075BCC]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {showNewChannel && (
                    <form onSubmit={createChannel} className="mt-2 flex gap-1 px-1">
                      <input
                        value={newChannelName}
                        onChange={(e) => setNewChannelName(e.target.value)}
                        placeholder="new-channel"
                        className="w-full rounded-lg border border-[#DCE6F5] bg-white px-2 py-1 text-xs"
                      />
                      <button type="submit" className="rounded-lg bg-[#075BCC] px-2 text-xs font-bold text-white">
                        Add
                      </button>
                    </form>
                  )}
                  <div className="mt-1.5 space-y-0.5">
                    {(detail?.channels || []).map((ch) => {
                      const active = activeChannel?.id === ch.id;
                      const Icon = ch.channel_type === "announcement" ? Megaphone : Hash;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => void selectChannel(ch)}
                          className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold ${
                            active
                              ? "bg-[#DCEBFF] font-bold text-[#061A48]"
                              : "text-[#495A7A] hover:bg-white hover:text-[#061A48]"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0 text-[#075BCC]" />
                          <span className="truncate">{ch.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {detail && detail.events.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-[#5A6B8C]">
                      <Calendar className="h-3.5 w-3.5" /> Events
                    </div>
                    <div className="mt-1.5 space-y-1.5 px-1">
                      {detail.events.map((ev) => (
                        <div key={ev.id} className="rounded-xl bg-white p-2.5 text-[11px]">
                          <p className="font-bold text-[#061A48]">{ev.title}</p>
                          <p className="text-[#5A6B8C]">{new Date(ev.starts_at).toLocaleString()}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-[#5A6B8C]">
                    <Users className="h-3.5 w-3.5" /> Members ({detail?.members.length ?? 0})
                  </div>
                  <div className="mt-1.5 space-y-1 px-2">
                    {(detail?.members || []).slice(0, 15).map((m) => (
                      <div key={m.user_id} className="flex items-center justify-between text-xs">
                        <span className="truncate text-[#2C3B59]">{m.full_name}</span>
                        <span className="text-[10px] font-semibold uppercase text-[#5A6B8C]">
                          {m.role_name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* 3. Main Live Chat Feed */}
        <section className="flex flex-1 flex-col bg-white">
          <div className="flex items-center justify-between border-b border-[#EEF3FB] px-5 py-3.5">
            <div className="flex items-center gap-2">
              {dmMode ? (
                <MessageCircle className="h-4 w-4 text-[#075BCC]" />
              ) : (
                <Hash className="h-4 w-4 text-[#075BCC]" />
              )}
              <div>
                <h1 className="text-sm font-extrabold text-[#061A48]">
                  {dmMode
                    ? dmList.find((d) => d.id === activeDmId)?.participants.join(", ") || "Direct Message"
                    : activeChannel?.name || "Channel"}
                </h1>
                {!dmMode && activeChannel?.description && (
                  <p className="text-[11px] text-[#5A6B8C]">{activeChannel.description}</p>
                )}
              </div>
              {activeTopic && (
                <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <span className={`h-1.5 w-1.5 rounded-full ${rtStatus === "connected" ? "bg-emerald-500 animate-pulse" : "bg-amber-400"}`} />
                  {rtStatus === "connected" ? `${onlineCount} online` : "Reconnecting"}
                </span>
              )}
            </div>
            {/* Mobile server switcher */}
            <select
              value={dmMode ? "__dm__" : activeCommunityId || ""}
              onChange={(e) => {
                if (e.target.value === "__dm__") setDmMode(true);
                else void selectCommunity(e.target.value);
              }}
              className="rounded-lg border border-[#DCE6F5] px-2 py-1 text-xs font-semibold md:hidden"
            >
              {communities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__dm__">Direct Messages</option>
            </select>
          </div>

          {showNewServer && (
            <form onSubmit={createServer} className="border-b border-[#DCE6F5] bg-[#EFF7FF] p-4 flex flex-wrap gap-2 items-center">
              <input
                required
                minLength={2}
                value={newServerName}
                onChange={(e) => setNewServerName(e.target.value)}
                placeholder="New community server name"
                className="rounded-xl border border-[#DCE6F5] bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={newServerDesc}
                onChange={(e) => setNewServerDesc(e.target.value)}
                placeholder="Short description"
                className="flex-1 rounded-xl border border-[#DCE6F5] bg-white px-3 py-1.5 text-xs"
              />
              <button type="submit" className="mastry-ribbon-gradient rounded-xl px-4 py-1.5 text-xs font-bold text-white">
                Create Server
              </button>
            </form>
          )}

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {dmMode ? (
              !activeDmId ? (
                <p className="py-10 text-center text-xs text-[#5A6B8C]">
                  Pick a conversation on the left or enter a Student/Recruiter email to start a DM.
                </p>
              ) : dmMessages.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#5A6B8C]">Say hello to start this DM.</p>
              ) : (
                dmMessages.map((m) => (
                  <div key={m.id} className="rounded-2xl bg-[#F8FAFE] px-4 py-2.5 text-sm">
                    <div className="flex items-center gap-2 text-xs">
                      <strong className="text-[#061A48]">{m.sender_name}</strong>
                      <span className="text-[10px] text-[#5A6B8C]">
                        {new Date(m.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#111F3F]">{m.body}</p>
                  </div>
                ))
              )
            ) : messages.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#5A6B8C]">
                No messages in <strong>#{activeChannel?.name}</strong> yet. Start the conversation!
              </div>
            ) : (
              messages.map((m) => {
                const parent = m.parent_message_id ? msgMap.get(m.parent_message_id) : null;
                return (
                  <div
                    key={m.id}
                    className="group rounded-2xl border border-transparent px-3 py-2 hover:border-[#EEF3FB] hover:bg-[#F8FAFE]"
                  >
                    {parent && (
                      <div className="mb-1 ml-2 border-l-2 border-[#079BEA] pl-2 text-[11px] text-[#5A6B8C]">
                        Replying to <strong>{parent.sender_name}</strong>: {parent.body.slice(0, 80)}
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <div className="mastry-ribbon-gradient flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white">
                          {m.sender_name[0]?.toUpperCase() || "U"}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold text-[#061A48]">
                              {m.sender_name}
                            </span>
                            {m.sender_role && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  m.sender_role === "Recruiter"
                                    ? "bg-[#EFF7FF] text-[#075BCC]"
                                    : "bg-slate-100 text-[#495A7A]"
                                }`}
                              >
                                {m.sender_role}
                              </span>
                            )}
                            <span className="text-[10px] text-[#5A6B8C]">
                              {new Date(m.created_at).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-[#111F3F]">{m.body}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {REACTION_EMOJIS.map((em) => {
                              const count = m.reaction_counts?.[em] || 0;
                              const active = m.my_reactions?.includes(em);
                              return (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => void toggleReaction(m.id, em)}
                                  className={`rounded-lg border px-2 py-0.5 text-[11px] transition ${
                                    active
                                      ? "border-[#075BCC] bg-[#EFF7FF] font-bold text-[#075BCC]"
                                      : count > 0
                                        ? "border-[#DCE6F5] bg-white text-[#495A7A]"
                                        : "border-transparent text-[#5A6B8C] opacity-0 group-hover:opacity-100 hover:bg-white"
                                  }`}
                                >
                                  {em} {count > 0 ? count : ""}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                        {m.sender_email && m.sender_email !== user.email && (
                          <button
                            type="button"
                            onClick={() => void startDmWithEmail(m.sender_email || "")}
                            title={`Direct message ${m.sender_name}`}
                            className="rounded-lg px-2 py-1 text-[11px] font-bold text-[#075BCC] hover:bg-white"
                          >
                            DM
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReplyTo(m)}
                          title="Reply"
                          className="rounded-lg p-1 text-[#5A6B8C] hover:bg-white hover:text-[#075BCC]"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-5 mb-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={dmMode ? sendDm : sendChannelMessage}
            className="border-t border-[#EEF3FB] p-3.5"
          >
            {replyTo && !dmMode && (
              <div className="mb-2 flex items-center justify-between rounded-xl bg-[#EFF7FF] px-3 py-1 text-xs text-[#075BCC]">
                <span>
                  Replying to <strong>{replyTo.sender_name}</strong>
                </span>
                <button type="button" onClick={() => setReplyTo(null)} className="font-bold">
                  Cancel
                </button>
              </div>
            )}
            {typingName && (
              <p className="mb-1.5 px-1 text-[11px] font-medium text-[#075BCC]">
                {typingName} is typing...
              </p>
            )}
            {!dmMode && activeChannel && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {["[Job Opening]", "[Proposal]", "[Discussion]", "[Preparation]"].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setMsgText((prev) => (prev.startsWith(tag) ? prev : `${tag} ${prev.replace(/^\[[^\]]+\]\s*/, "")}`))
                    }
                    className="rounded-lg border border-[#DCE6F5] bg-[#F8FAFE] px-2 py-0.5 text-[10px] font-bold text-[#495A7A] hover:border-[#075BCC] hover:bg-[#EFF7FF] hover:text-[#075BCC]"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2 rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 focus-within:border-[#075BCC]">
              <input
                value={msgText}
                onChange={(e) => {
                  setMsgText(e.target.value);
                  if (activeTopic && e.target.value.trim()) {
                    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                    realtimeClient.sendTyping(activeTopic);
                    typingTimeoutRef.current = setTimeout(() => {
                      // Send typing stopped implicitly by not sending more
                    }, 3000);
                  }
                }}
                disabled={dmMode ? !activeDmId : !activeChannel}
                placeholder={
                  dmMode
                    ? "Message directly..."
                    : `Message #${activeChannel?.name || "channel"}...`
                }
                className="flex-1 bg-transparent text-sm text-[#061A48] outline-none"
              />
              <button
                type="submit"
                disabled={!msgText.trim() || (dmMode ? !activeDmId : !activeChannel) || sending}
                className="mastry-ribbon-gradient inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {sending ? (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
