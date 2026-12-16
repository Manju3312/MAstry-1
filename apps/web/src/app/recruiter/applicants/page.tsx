"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ApplicantRow {
  id: string;
  job_id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  headline: string | null;
  status: string;
  submitted_at: string;
}

export default function AllApplicantsPage() {
  const [rows, setRows] = useState<ApplicantRow[]>([]);
  const [stageFilter, setStageFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<ApplicantRow[]>("/recruiter/applicants");
      setRows(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load applicants.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function moveStage(appId: string, status: string) {
    await apiFetch(`/recruiter/applications/${appId}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await load();
  }

  const visible = stageFilter === "all" ? rows : rows.filter((r) => r.status === stageFilter);

  return (
    <WorkspaceShell
      area="recruiter"
      title="All Applicants"
      subtitle="Unified applicant inbox across every active job requisition."
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {["all", "submitted", "under_review", "shortlisted", "interview", "selected", "rejected"].map((s) => (
          <button
            key={s}
            onClick={() => setStageFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
              stageFilter === s ? "bg-[#075BCC] text-white" : "border border-[var(--mastry-border)]"
            }`}
          >
            {s.replaceAll("_", " ")}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading candidate pool..." />
      ) : visible.length === 0 ? (
        <EmptyState title="No matching applicants" description="Try another stage filter or review active job postings." />
      ) : (
        <div className="grid gap-4">
          {visible.map((a) => (
            <Card key={a.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/recruiter/candidates/${a.id}`} className="text-base font-bold hover:text-[#075BCC]">
                    {a.candidate_name}
                  </Link>
                  <StatusBadge status={a.status} />
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  Applied for <span className="font-semibold text-[var(--mastry-text)]">{a.job_title}</span> • {a.candidate_email}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/recruiter/candidates/${a.id}`}
                  className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Review Candidate
                </Link>
                <button
                  onClick={() => void moveStage(a.id, "shortlisted")}
                  className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                >
                  Shortlist
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
