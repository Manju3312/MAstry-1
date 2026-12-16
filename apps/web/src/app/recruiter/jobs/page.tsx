"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface RecruiterJob {
  id: string;
  title: string;
  employment_type: string;
  work_mode: string;
  city: string | null;
  status: string;
  verification_status: string;
  applicants_count: number;
  created_at: string;
}

export default function RecruiterJobsPage() {
  const [jobs, setJobs] = useState<RecruiterJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<RecruiterJob[]>("/recruiter/jobs")
      .then(setJobs)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load jobs."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="recruiter"
      title="Company Job Requisitions"
      subtitle="Create, edit, submit for verification, and review applicants per role."
    >
      <div className="mb-5 flex justify-end">
        <Link href="/recruiter/jobs/create" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
          + Create New Job
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading company jobs..." />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No jobs posted yet"
          description="Post an internship or full-time opening to discover verified student talent."
          action={
            <Link href="/recruiter/jobs/create" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white">
              Post First Job
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {jobs.map((j) => (
            <Card key={j.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/recruiter/jobs/${j.id}`} className="text-base font-bold hover:text-[#075BCC]">
                    {j.title}
                  </Link>
                  <StatusBadge status={j.status} />
                  <StatusBadge status={j.verification_status} />
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  {j.city || "India"} • {j.work_mode} • {j.employment_type.replaceAll("_", " ")} • {j.applicants_count} applicants
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/recruiter/jobs/${j.id}/applicants`}
                  className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Applicants ({j.applicants_count})
                </Link>
                <Link
                  href={`/recruiter/jobs/${j.id}/edit`}
                  className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                >
                  Edit
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
