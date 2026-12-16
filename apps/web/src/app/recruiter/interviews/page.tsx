"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface RecruiterInterviewRow {
  id: string;
  application_id: string;
  candidate_name: string;
  job_title: string;
  title: string;
  scheduled_at: string;
  meeting_link: string | null;
  status: string;
}

export default function RecruiterInterviewsPage() {
  const [rows, setRows] = useState<RecruiterInterviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<RecruiterInterviewRow[]>("/recruiter/interviews")
      .then(setRows)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load interviews."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="recruiter"
      title="Scheduled Interviews"
      subtitle="Track upcoming candidate interview panels across all requisitions."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading interview schedule..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No interviews scheduled yet"
          description="Open any applicant dossier to schedule a technical or HR interview round."
          action={
            <Link href="/recruiter/applicants" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white">
              Browse Applicants
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {rows.map((iv) => (
            <Card key={iv.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold">{iv.title}</h3>
                  <StatusBadge status={iv.status} />
                </div>
                <p className="mt-1 text-sm text-[var(--mastry-muted)]">
                  {iv.candidate_name} • {iv.job_title}
                </p>
                <p className="mt-1 text-xs text-[#075BCC]">
                  {new Date(iv.scheduled_at).toLocaleString()} {iv.meeting_link ? `• ${iv.meeting_link}` : ""}
                </p>
              </div>
              <Link
                href={`/recruiter/candidates/${iv.application_id}`}
                className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
              >
                Open Candidate File
              </Link>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
