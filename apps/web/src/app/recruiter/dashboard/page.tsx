"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface RecruiterDashboardData {
  organization: { id: string; name: string; verification_status: string };
  pending_verification?: boolean;
  active_jobs: number;
  total_jobs: number;
  total_applications: number;
  shortlisted: number;
  interviews: number;
  selected: number;
  jobs: Array<{
    id: string;
    title: string;
    status: string;
    verification_status: string;
    city: string | null;
    work_mode: string;
  }>;
}

export default function RecruiterDashboardPage() {
  const [data, setData] = useState<RecruiterDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<RecruiterDashboardData>("/recruiter/dashboard")
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load recruiter dashboard."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="recruiter"
      title="Recruiter Hiring Dashboard"
      subtitle={data ? `${data.organization.name} • Live pipeline & job telemetry` : "Employer hiring workspace"}
    >
      {error && (
        <Card className="mb-5 border-[#C47A13]/40 bg-[#C47A13]/10">
          <p className="text-sm font-semibold text-[#C47A13]">{error}</p>
          <div className="mt-3 flex gap-3">
            <Link href="/recruiter/company/verification" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
              Submit Company Verification
            </Link>
            <Link href="/recruiter/onboarding" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold">
              Recruiter Onboarding
            </Link>
          </div>
        </Card>
      )}

      {loading ? (
        <LoadingBlock label="Loading employer metrics..." />
      ) : !data ? null : (
        <div className="space-y-6">
          {(data.pending_verification || data.organization.verification_status !== "verified") && (
            <Card className="border-[#C47A13]/40 bg-[#C47A13]/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#C47A13]">Organization verification status: {data.organization.verification_status}</p>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                    Submit your CIN / GSTIN / DPIIT reference so a MAstry admin can verify your employer account before posting jobs.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href="/recruiter/company/verification" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
                    Submit Company Verification
                  </Link>
                  <Link href="/recruiter/company" className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-semibold">
                    Edit Company Profile
                  </Link>
                </div>
              </div>
            </Card>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Active Jobs", value: data.active_jobs },
              { label: "Applications", value: data.total_applications },
              { label: "Shortlisted", value: data.shortlisted },
              { label: "Interviews", value: data.interviews },
              { label: "Selected", value: data.selected },
            ].map((stat) => (
              <Card key={stat.label}>
                <p className="text-xs font-semibold text-[var(--mastry-muted)]">{stat.label}</p>
                <p className="mt-2 text-2xl font-extrabold">{stat.value}</p>
              </Card>
            ))}
          </div>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Recent Job Requisitions</h2>
                <p className="text-xs text-[var(--mastry-muted)]">
                  Verification status: <StatusBadge status={data.organization.verification_status} />
                </p>
              </div>
              <Link
                href="/recruiter/jobs/create"
                className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
              >
                + Post New Job
              </Link>
            </div>
            <div className="space-y-3">
              {data.jobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <Link href={`/recruiter/jobs/${job.id}`} className="text-sm font-bold hover:text-[#075BCC]">
                      {job.title}
                    </Link>
                    <p className="text-xs text-[var(--mastry-muted)]">
                      {job.city || "India"} • {job.work_mode}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={job.status} />
                    <Link
                      href={`/recruiter/jobs/${job.id}/applicants`}
                      className="rounded-lg border border-[var(--mastry-border)] px-3 py-1 text-xs font-semibold hover:border-[#075BCC]"
                    >
                      Applicants
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
