"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ApplicationDetail {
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
  events: Array<{
    id: string;
    event_type: string;
    previous_status: string | null;
    new_status: string | null;
    source: string;
    note: string | null;
    created_at: string;
  }>;
}

export default function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<ApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<ApplicationDetail>(`/applications/${id}`);
      setItem(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load application details.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) void load();
  }, [id]);

  async function withdraw() {
    setWithdrawing(true);
    try {
      await apiFetch(`/applications/${id}/withdraw`, { method: "POST" });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to withdraw.");
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title={item ? item.job_title : "Application Details"}
      subtitle={item ? `${item.company_name} • Full status audit & consent record` : undefined}
    >
      <div className="mb-4">
        <Link href="/dashboard/applications" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Applications
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Fetching application record..." />
      ) : !item ? null : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--mastry-border)] pb-4">
              <div>
                <h2 className="text-lg font-bold">{item.job_title}</h2>
                <p className="text-sm text-[var(--mastry-muted)]">{item.company_name}</p>
              </div>
              <StatusBadge status={item.status} />
            </div>

            <div className="mt-5">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">
                Status History & Audit Timeline
              </h3>
              <div className="mt-4 space-y-4">
                {item.events.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold capitalize">
                        {ev.event_type.replaceAll("_", " ")}
                      </span>
                      <span className="text-xs text-[var(--mastry-muted)]">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                    {ev.note && <p className="mt-1 text-sm text-[var(--mastry-text)]">{ev.note}</p>}
                    <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                      Source: {ev.source} {ev.new_status ? `• Stage: ${ev.new_status.replaceAll("_", " ")}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <h3 className="text-base font-bold">Submission Metadata</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--mastry-muted)]">Channel</span>
                <span className="font-semibold capitalize">{item.submission_channel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--mastry-muted)]">Origin</span>
                <span className="font-semibold capitalize">{item.source.replaceAll("_", " ")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--mastry-muted)]">Submitted</span>
                <span className="font-semibold">
                  {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : "Draft"}
                </span>
              </div>
            </div>
            {item.resume_title && (
              <div className="rounded-xl bg-[#EFF8FF] p-3 text-xs text-[#071B4B]">
                <p className="font-semibold">Tailored Resume Attached</p>
                <p className="mt-0.5">{item.resume_title}</p>
                <Link href="/dashboard/resume/versions" className="mt-2 inline-block font-semibold text-[#075BCC] underline">
                  Inspect Resume Versions
                </Link>
              </div>
            )}
            <Link
              href={`/dashboard/jobs/${item.job_id}`}
              className="block w-full rounded-xl border border-[var(--mastry-border)] py-2 text-center text-sm font-semibold hover:border-[#075BCC]"
            >
              View Job Details
            </Link>
            {!["withdrawn", "rejected", "selected"].includes(item.status) && (
              <button
                disabled={withdrawing}
                onClick={() => void withdraw()}
                className="w-full rounded-xl bg-[#D34E5B]/10 py-2 text-sm font-semibold text-[#D34E5B] hover:bg-[#D34E5B]/20 disabled:opacity-50"
              >
                {withdrawing ? "Withdrawing..." : "Withdraw Application"}
              </button>
            )}
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
