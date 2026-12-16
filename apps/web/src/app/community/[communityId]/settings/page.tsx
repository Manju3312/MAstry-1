"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function CommunitySettingsPage() {
  const { communityId } = useParams<{ communityId: string }>();
  const [channelName, setChannelName] = useState("");
  const [channelType, setChannelType] = useState("text");
  const [reportReason, setReportReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function addChannel(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const ch = await apiFetch<{ slug: string }>(`/communities/${communityId}/channels`, {
        method: "POST",
        body: JSON.stringify({ name: channelName, channel_type: channelType }),
      });
      setChannelName("");
      setFeedback(`Channel #${ch.slug} created.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not add channel.");
    }
  }

  async function fileReport(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      await apiFetch(
        `/communities/report?target_type=community&target_id=${encodeURIComponent(communityId)}&reason=${encodeURIComponent(reportReason)}`,
        { method: "POST" }
      );
      setReportReason("");
      setFeedback("Moderation report logged for admin review.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit moderation report.");
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Community Settings & Safety"
      subtitle="Manage channels (for server owners/moderators) or submit community moderation reports."
    >
      <div className="mb-4">
        <Link href={`/community/${communityId}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Server
        </Link>
      </div>
      {feedback && (
        <div className="mb-4 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-3 text-sm text-[#138A62]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="text-base font-bold">Add Channel (Owners / Moderators)</h2>
          <form onSubmit={(e) => void addChannel(e)} className="mt-3 space-y-3">
            <input
              required
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder="Channel name (e.g. system-design)"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <select
              value={channelType}
              onChange={(e) => setChannelType(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            >
              <option value="text">Text Channel</option>
              <option value="announcement">Announcement Channel</option>
            </select>
            <button type="submit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white">
              Create Channel
            </button>
          </form>
        </Card>

        <Card>
          <h2 className="text-base font-bold">Report Abuse or Spam</h2>
          <form onSubmit={(e) => void fileReport(e)} className="mt-3 space-y-3">
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the guideline violation..."
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-xl bg-[#D34E5B] px-4 py-2 text-sm font-semibold text-white">
              Submit Moderation Report
            </button>
          </form>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
