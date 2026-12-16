"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunityDetail {
  id: string;
  name: string;
  channels: Array<{ id: string; name: string; slug: string; description: string | null }>;
}

interface ChannelMsg {
  id: string;
  sender_name: string;
  body: string;
  reactions: number;
  created_at: string;
}

export default function CommunityChannelPage() {
  const { communityId, channelSlug } = useParams<{ communityId: string; channelSlug: string }>();
  const [comm, setComm] = useState<CommunityDetail | null>(null);
  const [channelId, setChannelId] = useState("");
  const [messages, setMessages] = useState<ChannelMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadChannel() {
    setLoading(true);
    try {
      const data = await apiFetch<CommunityDetail>(`/communities/${communityId}`);
      setComm(data);
      const target = data.channels.find((c) => c.slug === channelSlug) || data.channels[0];
      if (target) {
        setChannelId(target.id);
        const msgs = await apiFetch<ChannelMsg[]>(`/channels/${target.id}/messages`);
        setMessages(msgs);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load channel.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (communityId) void loadChannel();
  }, [communityId, channelSlug]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !channelId) return;
    await apiFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify({ body: draft.trim() }),
    });
    setDraft("");
    const msgs = await apiFetch<ChannelMsg[]>(`/channels/${channelId}/messages`);
    setMessages(msgs);
  }

  return (
    <WorkspaceShell
      area="student"
      title={`#${channelSlug}`}
      subtitle={comm ? `Channel in ${comm.name}` : "Community channel"}
    >
      <div className="mb-4">
        <Link href={`/community/${communityId}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to {comm?.name || "Community"}
        </Link>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading channel messages..." />
      ) : (
        <Card className="space-y-4">
          <div className="max-h-[420px] space-y-3 overflow-y-auto">
            {messages.map((m) => (
              <div key={m.id} className="rounded-xl bg-[var(--mastry-bg)] p-3">
                <div className="flex justify-between text-xs">
                  <span className="font-bold">{m.sender_name}</span>
                  <span className="text-[var(--mastry-muted)]">{new Date(m.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-sm">{m.body}</p>
              </div>
            ))}
          </div>
          <form onSubmit={(e) => void send(e)} className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Post a message in #${channelSlug}...`}
              className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white">
              Send
            </button>
          </form>
        </Card>
      )}
    </WorkspaceShell>
  );
}
