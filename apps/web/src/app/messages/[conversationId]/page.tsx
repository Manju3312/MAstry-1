"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface DirectMsg {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  created_at: string;
}

export default function ConversationThreadPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const [messages, setMessages] = useState<DirectMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<DirectMsg[]>(`/messages/conversations/${conversationId}`);
      setMessages(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load messages.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (conversationId) void load();
  }, [conversationId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    await apiFetch(`/messages/conversations/${conversationId}`, {
      method: "POST",
      body: JSON.stringify({ body: draft.trim() }),
    });
    setDraft("");
    await load();
  }

  return (
    <WorkspaceShell
      area="student"
      title="Direct Message Thread"
      subtitle="Persistent encrypted-in-transit messaging backed by PostgreSQL."
    >
      <div className="mb-4">
        <Link href="/messages" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← All Conversations
        </Link>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading thread..." />
      ) : (
        <Card className="space-y-4">
          <div className="max-h-[400px] space-y-3 overflow-y-auto">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--mastry-muted)]">
                No messages yet. Say hello!
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="rounded-xl bg-[var(--mastry-bg)] p-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold">{m.sender_name}</span>
                    <span className="text-[var(--mastry-muted)]">{new Date(m.created_at).toLocaleString()}</span>
                  </div>
                  <p className="mt-1 text-sm">{m.body}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={(e) => void send(e)} className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-xl bg-[#075BCC] px-5 py-2 text-sm font-semibold text-white">
              Send
            </button>
          </form>
        </Card>
      )}
    </WorkspaceShell>
  );
}
