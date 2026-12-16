"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ConversationItem {
  id: string;
  participants: string[];
}

export default function MessagesPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<ConversationItem[]>("/messages/conversations");
      setConversations(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load direct messages.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function startChat(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await apiFetch<{ id: string }>(
        `/messages/conversations?recipient_email=${encodeURIComponent(recipientEmail.trim())}`,
        { method: "POST" }
      );
      router.push(`/messages/${res.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not start conversation.");
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Direct Messages"
      subtitle="Connect directly with peers, mentors, and recruiters on MAstry."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-base font-bold">Active Conversations</h2>
          {loading ? (
            <LoadingBlock label="Loading conversations..." />
          ) : conversations.length === 0 ? (
            <EmptyState
              title="No direct conversations yet"
              description="Start a new thread using a registered MAstry email address (for example recruiter@mastry.in)."
            />
          ) : (
            <div className="space-y-2.5">
              {conversations.map((c) => (
                <Link
                  key={c.id}
                  href={`/messages/${c.id}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--mastry-border)] p-3.5 hover:border-[#075BCC]"
                >
                  <span className="text-sm font-bold">{c.participants.join(", ")}</span>
                  <span className="text-xs font-semibold text-[#075BCC]">Open Thread →</span>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-base font-bold">Start New Message</h2>
          <form onSubmit={(e) => void startChat(e)} className="mt-3 space-y-3">
            <input
              required
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Recipient email (e.g. recruiter@mastry.in)"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-sm font-semibold text-white">
              Open Direct Thread
            </button>
          </form>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
