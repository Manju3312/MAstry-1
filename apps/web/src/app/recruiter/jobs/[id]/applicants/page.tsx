"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ApplicantRow {
  id: string;
  job_id: string;
  job_title: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  headline: string | null;
  status: string;
  submitted_at: string;
}

export default function JobApplicantsPage() {
  const { id } = useParams<{ id: string }>();
  const [rows, setRows] = useState<ApplicantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<ApplicantRow[]>(`/recruiter/applicants?job_id=${encodeURIComponent(id)}`);
      setRows(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load applicants.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) void load();
  }, [id]);

  async function moveStage(appId: string, status: string) {
    await apiFetch(`/recruiter/applications/${appId}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await load();
  }

  return (
    <WorkspaceShell area="recruiter" title="Role Applicants" subtitle="Review candidate profiles, tailored resumes, and move stages.">
      <div className="mb-4">
        <Link href={`/recruiter/jobs/${id}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Job
        </Link>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading applicants..." />
      ) : rows.length === 0 ? (
        <EmptyState title="No applicants yet" description="Candidates will appear here once they submit an authorized application." />
      ) : (
        <div className="grid gap-4">
          {rows.map((a) => (
            <Card key={a.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <Link href={`/recruiter/candidates/${a.id}`} className="text-base font-bold hover:text-[#075BCC]">
                    {a.candidate_name}
                  </Link>
                  <StatusBadge status={a.status} />
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {a.candidate_email} {a.headline ? `• ${a.headline}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/recruiter/candidates/${a.id}`}
                  className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                >
                  Open Candidate File
                </Link>
                <button
                  onClick={() => void moveStage(a.id, "shortlisted")}
                  className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Shortlist
                </button>
                <button
                  onClick={() => void moveStage(a.id, "rejected")}
                  className="rounded-xl border border-[#D34E5B]/40 px-3 py-1.5 text-xs font-semibold text-[#D34E5B]"
                >
                  Reject
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
