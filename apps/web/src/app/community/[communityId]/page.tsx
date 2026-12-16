"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunityDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  visibility: string;
  is_member: boolean;
  channels: Array<{ id: string; name: string; slug: string; channel_type: string; description: string | null }>;
  members: Array<{ user_id: string; role_name: string; full_name: string }>;
  events: Array<{ id: string; title: string; description: string | null; starts_at: string; location: string | null }>;
}

interface ChannelMsg {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  reactions: number;
  created_at: string;
}

export default function CommunityServerPage() {
  const { communityId } = useParams<{ communityId: string }>();
  const [comm, setComm] = useState<CommunityDetail | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string>("");
  const [messages, setMessages] = useState<ChannelMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadServer() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<CommunityDetail>(`/communities/${communityId}`);
      setComm(data);
      if (data.channels.length > 0 && !activeChannelId) {
        setActiveChannelId(data.channels[0].id);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load community.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMessages(channelId: string) {
    if (!channelId) return;
    try {
      const msgs = await apiFetch<ChannelMsg[]>(`/channels/${channelId}/messages`);
      setMessages(msgs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load channel messages.");
    }
  }

  useEffect(() => {
    if (communityId) void loadServer();
  }, [communityId]);

  useEffect(() => {
    if (activeChannelId) void loadMessages(activeChannelId);
  }, [activeChannelId]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !activeChannelId) return;
    await apiFetch(`/channels/${activeChannelId}/messages`, {
      method: "POST",
      body: JSON.stringify({ body: draft.trim() }),
    });
    setDraft("");
    await loadMessages(activeChannelId);
  }

  async function react(msgId: string) {
    await apiFetch(`/messages/${msgId}/react?emoji=${encodeURIComponent("👍")}`, { method: "POST" });
    await loadMessages(activeChannelId);
  }

  async function leave() {
    await apiFetch(`/communities/${communityId}/leave`, { method: "POST" });
    await loadServer();
  }

  const activeChannel = comm?.channels.find((c) => c.id === activeChannelId);

  return (
    <WorkspaceShell
      area="student"
      title={comm ? comm.name : "Community Server"}
      subtitle={comm ? `${comm.category} • ${comm.members.length} members` : undefined}
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Connecting to community channels..." />
      ) : !comm ? null : (
        <div className="grid gap-5 lg:grid-cols-4">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[var(--mastry-muted)]">Channels</span>
              <StatusBadge status={comm.visibility} />
            </div>
            <div className="space-y-1">
              {comm.channels.map((ch) => (
                <div key={ch.id} className="flex items-center justify-between gap-1">
                  <button
                    onClick={() => setActiveChannelId(ch.id)}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-left text-sm ${
                      activeChannelId === ch.id
                        ? "bg-[#EFF8FF] font-semibold text-[#075BCC]"
                        : "hover:bg-[var(--mastry-bg)]"
                    }`}
                  >
                    # {ch.slug}
                  </button>
                  <Link
                    href={`/community/${comm.id}/${ch.slug}`}
                    className="px-1.5 text-[11px] text-[var(--mastry-muted)] hover:text-[#075BCC]"
                    title="Open permalink"
                  >
                    ↗
                  </Link>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 border-t border-[var(--mastry-border)] pt-3 text-xs font-semibold">
              <Link href={`/community/${comm.id}/members`} className="block py-1 hover:text-[#075BCC]">
                Members ({comm.members.length})
              </Link>
              <Link href={`/community/${comm.id}/events`} className="block py-1 hover:text-[#075BCC]">
                Events ({comm.events.length})
              </Link>
              <Link href={`/community/${comm.id}/settings`} className="block py-1 hover:text-[#075BCC]">
                Server Settings & Moderation
              </Link>
              {comm.is_member && (
                <button onClick={() => void leave()} className="block py-1 text-left text-[#D34E5B] hover:underline">
                  Leave Server
                </button>
              )}
            </div>
          </Card>

          <Card className="flex min-h-[420px] flex-col justify-between lg:col-span-3">
            <div>
              <div className="border-b border-[var(--mastry-border)] pb-3">
                <h2 className="text-base font-bold">#{activeChannel?.slug || "general"}</h2>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {activeChannel?.description || comm.description || "Server channel discussion"}
                </p>
              </div>
              <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
                {messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--mastry-muted)]">
                    No messages yet. Start the discussion below.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="rounded-xl bg-[var(--mastry-bg)] p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">{m.sender_name}</span>
                        <span className="text-[var(--mastry-muted)]">
                          {new Date(m.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-sm">{m.body}</p>
                      <button
                        onClick={() => void react(m.id)}
                        className="mt-2 rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-2 py-0.5 text-xs hover:border-[#075BCC]"
                      >
                        👍 {m.reactions}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form onSubmit={(e) => void sendMessage(e)} className="mt-4 flex gap-2 border-t border-[var(--mastry-border)] pt-3">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message #${activeChannel?.slug || "general"}`}
                className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#071B4B]"
              >
                Send
              </button>
            </form>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
