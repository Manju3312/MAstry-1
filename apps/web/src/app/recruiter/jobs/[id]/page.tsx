"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface RecruiterJobDetail {
  id: string;
  title: string;
  description: string;
  responsibilities: string | null;
  education_criteria: string | null;
  employment_type: string;
  work_mode: string;
  city: string | null;
  salary_min: number | null;
  salary_max: number | null;
  status: string;
  verification_status: string;
  required_skills: string[];
  preferred_skills: string[];
  applicants_count: number;
}

export default function RecruiterJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<RecruiterJobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    apiFetch<RecruiterJobDetail>(`/recruiter/jobs/${id}`)
      .then(setJob)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load job."))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <WorkspaceShell
      area="recruiter"
      title={job ? job.title : "Job Requisition"}
      subtitle={job ? `${job.city || "India"} • ${job.work_mode} • ${job.applicants_count} applicants` : undefined}
    >
      <div className="mb-4 flex flex-wrap justify-between gap-2">
        <Link href="/recruiter/jobs" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to My Jobs
        </Link>
        {job && (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/recruiter/jobs/${job.id}/applicants`}
              className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white"
            >
              Review Applicants ({job.applicants_count})
            </Link>
            <Link
              href={`/recruiter/jobs/${job.id}/verification`}
              className="rounded-xl border border-[#075BCC]/40 bg-[#EFF8FF] px-4 py-2 text-xs font-semibold text-[#075BCC]"
            >
              Verification & Publish
            </Link>
            <Link
              href={`/recruiter/jobs/${job.id}/edit`}
              className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold"
            >
              Edit Job
            </Link>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading job specification..." />
      ) : !job ? null : (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={job.status} />
            <VerificationBadge
              status={
                job.verification_status === "verified"
                  ? "verified_job"
                  : job.verification_status === "pending"
                  ? "pending_review"
                  : job.verification_status
              }
            />
            <span className="text-xs text-[var(--mastry-muted)]">{job.employment_type.replaceAll("_", " ")}</span>
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">Description</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm">{job.description}</p>
          </div>
          {job.responsibilities && (
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">Responsibilities</h2>
              <p className="mt-1 whitespace-pre-wrap text-sm">{job.responsibilities}</p>
            </div>
          )}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">Required Skills</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {job.required_skills.map((s) => (
                <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">
                  {s}
                </span>
              ))}
            </div>
          </div>
        </Card>
      )}
    </WorkspaceShell>
  );
}
