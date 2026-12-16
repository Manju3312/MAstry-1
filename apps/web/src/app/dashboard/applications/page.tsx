"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ApplicationItem {
  id: string;
  job_id: string;
  job_title: string;
  company_name: string;
  status: string;
  source: string;
  submission_channel: string;
  resume_version_id: string | null;
  resume_title: string | null;
  submitted_at: string | null;
  created_at: string;
}

export default function ApplicationsPage() {
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<ApplicationItem[]>("/applications");
      setItems(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load applications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function withdraw(id: string) {
    setBusyId(id);
    try {
      await apiFetch(`/applications/${id}/withdraw`, { method: "POST" });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to withdraw application.");
    } finally {
      setBusyId(null);
    }
  }

  const statuses = ["all", "submitted", "under_review", "shortlisted", "interview", "selected", "rejected", "withdrawn"];
  const visible = filter === "all" ? items : items.filter((i) => i.status === filter);

  return (
    <WorkspaceShell
      area="student"
      title="Application Tracker"
      subtitle="Every submitted, shortlisted, interview-stage, and AI-assisted application with audit history."
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {statuses.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                filter === s
                  ? "bg-[#075BCC] text-white"
                  : "border border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)]"
              }`}
            >
              {s.replaceAll("_", " ")}
            </button>
          ))}
        </div>
        <Link
          href="/dashboard/ai-agent"
          className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
        >
          Launch AI Career Agent
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading your applications..." />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No applications match this status"
          description="Explore verified roles or run the AI Career Agent to tailor your default resume and submit approved applications."
          action={
            <Link
              href="/dashboard/jobs"
              className="inline-block rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white"
            >
              Explore Jobs
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {visible.map((app) => (
            <Card key={app.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dashboard/applications/${app.id}`}
                    className="text-base font-bold text-[var(--mastry-text)] hover:text-[#075BCC]"
                  >
                    {app.job_title}
                  </Link>
                  <StatusBadge status={app.status} />
                </div>
                <p className="mt-1 text-sm text-[var(--mastry-muted)]">
                  {app.company_name} • Channel: {app.submission_channel} • Source: {app.source}
                </p>
                {app.resume_title && (
                  <p className="mt-1 text-xs text-[#075BCC]">
                    Resume version: {app.resume_title}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/dashboard/applications/${app.id}`}
                  className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-xs font-semibold text-[var(--mastry-text)] hover:border-[#075BCC]"
                >
                  View Timeline
                </Link>
                {!["withdrawn", "rejected", "selected"].includes(app.status) && (
                  <button
                    disabled={busyId === app.id}
                    onClick={() => void withdraw(app.id)}
                    className="rounded-xl border border-[#D34E5B]/30 px-3 py-2 text-xs font-semibold text-[#D34E5B] hover:bg-[#D34E5B]/10 disabled:opacity-50"
                  >
                    {busyId === app.id ? "Withdrawing..." : "Withdraw"}
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
