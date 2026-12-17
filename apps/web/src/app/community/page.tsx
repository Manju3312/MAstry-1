"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Compass, Hash, MessageSquare, Paperclip, Plus, Send, ThumbsUp, Users } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunitySummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  visibility: string;
  members_count: number;
  is_member: boolean;
  channels: Array<{ id: string; name: string; slug: string; channel_type: string }>;
}

interface ChannelMsg {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  reactions: number;
  created_at: string;
}

export default function CommunityHomePage() {
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [activeChannelId, setActiveChannelId] = useState<string>("");
  const [messages, setMessages] = useState<ChannelMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadCommunities() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<CommunitySummary[]>("/communities");
      setCommunities(data);
      const preferred = data.find((c) => c.is_member) || data[0];
      if (preferred) {
        setSelectedId((prev) => prev || preferred.id);
        if (preferred.channels.length > 0) {
          setActiveChannelId((prev) => prev || preferred.channels[0].id);
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load communities.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMessages(channelId: string) {
    if (!channelId) return;
    try {
      const msgs = await apiFetch<ChannelMsg[]>(`/channels/${channelId}/messages`);
      setMessages(msgs);
    } catch {
      setMessages([]);
    }
  }

  useEffect(() => {
    void loadCommunities();
  }, []);

  useEffect(() => {
    if (activeChannelId) void loadMessages(activeChannelId);
  }, [activeChannelId]);

  const activeCommunity = communities.find((c) => c.id === selectedId) || communities[0];
  const activeChannel =
    activeCommunity?.channels.find((ch) => ch.id === activeChannelId) || activeCommunity?.channels[0];

  function selectCommunity(comm: CommunitySummary) {
    setSelectedId(comm.id);
    if (comm.channels.length > 0) {
      setActiveChannelId(comm.channels[0].id);
    } else {
      setActiveChannelId("");
      setMessages([]);
    }
  }

  async function join(id: string) {
    try {
      await apiFetch(`/communities/${id}/join`, { method: "POST" });
      await loadCommunities();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to join community.");
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !activeChannel) return;
    try {
      await apiFetch(`/channels/${activeChannel.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: draft.trim() }),
      });
      setDraft("");
      await loadMessages(activeChannel.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Join this server before posting.");
    }
  }

  async function react(msgId: string) {
    if (!activeChannel) return;
    await apiFetch(`/messages/${msgId}/react?emoji=${encodeURIComponent("👍")}`, { method: "POST" });
    await loadMessages(activeChannel.id);
  }

  return (
    <WorkspaceShell
      area="student"
      title="Community"
      subtitle="College hubs, technical cohorts, placement prep channels, and peer discussions."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Link
            href="/community/explore"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold hover:border-[#0056C8]"
          >
            <Compass size={14} className="text-[#0056C8]" /> Explore Communities
          </Link>
          <Link
            href="/messages"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold hover:border-[#0056C8]"
          >
            <MessageSquare size={14} className="text-[#0056C8]" /> Direct Messages
          </Link>
        </div>
        <Link
          href="/community/create"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#031B4E]"
        >
          <Plus size={14} /> Create Community
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-xs font-semibold text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Connecting to MAstry Community Hub..." />
      ) : communities.length === 0 ? (
        <EmptyState
          title="No communities created yet"
          description="Start the first server for your college, AI cohort, or placement preparation group."
          action={
            <Link href="/community/create" className="rounded-xl bg-[#0056C8] px-4 py-2 text-sm font-bold text-white">
              + Create Community
            </Link>
          }
        />
      ) : (
        <div className="grid overflow-hidden rounded-3xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] shadow-[var(--mastry-shadow-sm)] lg:grid-cols-12">
          {/* Left Rail: My Communities + Channels matching showcase */}
          <div className="border-b border-[var(--mastry-border)] bg-[#F5F8FF]/60 p-4 dark:bg-[#0B1730] lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--mastry-muted)]">
              My Communities
            </div>
            <div className="space-y-1.5">
              {communities.map((c) => {
                const isSelected = activeCommunity?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectCommunity(c)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                      isSelected
                        ? "bg-[#EBF2FF] text-[#0056C8] dark:bg-[#17346B] dark:text-white"
                        : "text-[var(--mastry-muted)] hover:bg-white dark:hover:bg-[#132852]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Users size={14} className="shrink-0" />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="tabular-nums text-[10px] opacity-75">{c.members_count}</span>
                  </button>
                );
              })}
            </div>

            {activeCommunity && activeCommunity.channels.length > 0 && (
              <div className="mt-5 border-t border-[var(--mastry-border)] pt-4">
                <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[var(--mastry-muted)]">
                  Channels in {activeCommunity.name}
                </div>
                <div className="space-y-1">
                  {activeCommunity.channels.map((ch) => {
                    const chActive = activeChannel?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveChannelId(ch.id)}
                        className={`flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                          chActive
                            ? "bg-[#0056C8] text-white"
                            : "text-[var(--mastry-muted)] hover:bg-white dark:hover:bg-[#132852]"
                        }`}
                      >
                        <Hash size={13} />
                        <span className="truncate">{ch.slug}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-[var(--mastry-border)] pt-3">
              <Link
                href="/community/explore"
                className="flex items-center gap-2 text-xs font-bold text-[#0056C8] hover:underline"
              >
                <Compass size={14} /> Explore Communities
              </Link>
            </div>
          </div>

          {/* Right Pane: Live Channel Stream */}
          <div className="flex min-h-[480px] flex-col justify-between p-5 lg:col-span-8">
            {activeCommunity ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mastry-border)] pb-3.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="flex items-center gap-1 text-base font-extrabold">
                          <Hash size={16} className="text-[#0056C8]" />
                          {activeChannel?.slug || "general"}
                        </h2>
                        <StatusBadge status={activeCommunity.visibility} />
                      </div>
                      <p className="tabular-nums text-xs text-[var(--mastry-muted)]">
                        {activeCommunity.members_count} members · {activeCommunity.name}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {!activeCommunity.is_member ? (
                        <button
                          type="button"
                          onClick={() => void join(activeCommunity.id)}
                          className="rounded-xl bg-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                        >
                          Join Server
                        </button>
                      ) : (
                        <Link
                          href={`/community/${activeCommunity.id}`}
                          className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                        >
                          Full Server View ↗
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
                    {messages.length === 0 ? (
                      <p className="py-12 text-center text-sm text-[var(--mastry-muted)]">
                        No messages yet in #{activeChannel?.slug || "general"}. Start the conversation below!
                      </p>
                    ) : (
                      messages.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-start gap-3 rounded-2xl bg-[#F5F8FF] p-3.5 dark:bg-[#0B1730]"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#031B4E] to-[#0056C8] text-xs font-extrabold text-white">
                            {(m.sender_name || "U")[0].toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-extrabold">{m.sender_name}</span>
                              <span className="text-[11px] text-[var(--mastry-muted)]">
                                {new Date(m.created_at).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-[var(--mastry-text)]">{m.body}</p>
                            <button
                              type="button"
                              onClick={() => void react(m.id)}
                              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-2 py-0.5 text-xs font-bold hover:border-[#0056C8]"
                            >
                              <ThumbsUp size={11} className="text-[#0056C8]" />{" "}
                              <span className="tabular-nums">{m.reactions}</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <form
                  onSubmit={(e) => void sendMessage(e)}
                  className="mt-4 flex items-center gap-2 rounded-full border border-[var(--mastry-border)] bg-[#F5F8FF] px-4 py-1.5 dark:bg-[#0B1730]"
                >
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message #${activeChannel?.slug || "general"}...`}
                    className="w-full bg-transparent py-1 text-sm outline-none"
                  />
                  <span className="text-[var(--mastry-muted)]">
                    <Paperclip size={15} />
                  </span>
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0056C8] text-white hover:bg-[#031B4E]"
                  >
                    <Send size={14} />
                  </button>
                </form>
              </>
            ) : null}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
