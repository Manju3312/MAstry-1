"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CampusDashboardData {
  institution: { id: string; name: string; city: string | null; verification_status?: string };
  pending_verification?: boolean;
  total_campaigns: number;
  open_campaigns: number;
  linked_students: number;
  pending_invitations: number;
  announcements: Array<{ id: string; title: string; body: string; created_at: string }>;
}

export default function CampusDashboardPage() {
  const [data, setData] = useState<CampusDashboardData | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<CampusDashboardData>("/campus/dashboard");
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load campus dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch(`/campus/announcements?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`, {
        method: "POST",
      });
      setTitle("");
      setBody("");
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to publish announcement.");
    }
  }

  return (
    <WorkspaceShell
      area="campus"
      title={data ? data.institution.name : "Campus Placement Hub"}
      subtitle="Consent-verified student directory, placement drives, and campus announcements."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading institution workspace..." />
      ) : !data ? null : (
        <div className="space-y-6">
          {(data.pending_verification || (data.institution.verification_status && data.institution.verification_status !== "verified")) && (
            <Card className="border-[#C47A13]/40 bg-[#C47A13]/10">
              <p className="text-sm font-bold text-[#C47A13]">
                Institution verification status: {data.institution.verification_status || "pending"}
              </p>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                MAstry administrators review institutional credentials before enabling student invitations, placement drives, and announcements.
              </p>
            </Card>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Consented Students</p>
              <p className="mt-2 text-2xl font-extrabold">{data.linked_students}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Pending Consent</p>
              <p className="mt-2 text-2xl font-extrabold">{data.pending_invitations}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Open Campaigns</p>
              <p className="mt-2 text-2xl font-extrabold">{data.open_campaigns}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Total Campaigns</p>
              <p className="mt-2 text-2xl font-extrabold">{data.total_campaigns}</p>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Campus Placement Announcements</h2>
                <Link href="/campus/placements" className="text-xs font-semibold text-[#075BCC] hover:underline">
                  Manage Placement Drives →
                </Link>
              </div>
              {data.announcements.length === 0 ? (
                <p className="text-sm text-[var(--mastry-muted)]">No campus announcements published yet.</p>
              ) : (
                data.announcements.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[var(--mastry-border)] p-3.5">
                    <div className="flex justify-between gap-2">
                      <h3 className="text-sm font-bold">{a.title}</h3>
                      <span className="text-xs text-[var(--mastry-muted)]">
                        {new Date(a.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--mastry-muted)]">{a.body}</p>
                  </div>
                ))
              )}
            </Card>

            <Card>
              <h2 className="text-base font-bold">Publish Announcement</h2>
              <form onSubmit={(e) => void postAnnouncement(e)} className="mt-3 space-y-3">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Drive update or seminar notice"
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
                <textarea
                  required
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Eligibility details, schedule, and instructions..."
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
                <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-xs font-semibold text-white">
                  Broadcast Notice
                </button>
              </form>
            </Card>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
