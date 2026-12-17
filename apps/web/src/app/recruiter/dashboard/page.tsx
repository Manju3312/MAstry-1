"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Award,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Plus,
  TrendingUp,
  Users,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  Card,
  EmptyState,
  LoadingBlock,
  RoleHeroBanner,
  StatusBadge,
} from "@/components/ui/Primitives";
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

interface ApplicantItem {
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

interface InterviewItem {
  id: string;
  application_id: string;
  candidate_name: string;
  job_title: string;
  title: string;
  scheduled_at: string;
  status: string;
}

export default function RecruiterDashboardPage() {
  const [data, setData] = useState<RecruiterDashboardData | null>(null);
  const [applicants, setApplicants] = useState<ApplicantItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch<RecruiterDashboardData>("/recruiter/dashboard"),
      apiFetch<ApplicantItem[]>("/recruiter/applicants").catch(() => []),
      apiFetch<InterviewItem[]>("/recruiter/interviews").catch(() => []),
    ])
      .then(([dash, apps, ivs]) => {
        setData(dash);
        setApplicants(apps || []);
        setInterviews(ivs || []);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load recruiter dashboard."))
      .finally(() => setLoading(false));
  }, []);

  const isVerified = data && !data.pending_verification && data.organization.verification_status === "verified";

  return (
    <WorkspaceShell
      area="recruiter"
      title="Recruiter Dashboard"
      subtitle={data ? `${data.organization.name} • Live pipeline, applicants & verified requisitions` : "MAstry Recruit workspace"}
    >
      {error && (
        <Card className="mb-5 border-[#C47A13]/40 bg-[#C47A13]/10">
          <p className="text-sm font-semibold text-[#C47A13]">{error}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link href="/recruiter/company/verification" className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white">
              Submit Company Verification
            </Link>
            <Link href="/recruiter/onboarding" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold">
              Recruiter Onboarding
            </Link>
          </div>
        </Card>
      )}

      {loading ? (
        <LoadingBlock label="Loading employer metrics..." />
      ) : !data ? null : (
        <div className="space-y-6">
          {!isVerified && (
            <Card className="border-[#C47A13]/40 bg-[#C47A13]/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold text-[#C47A13]">
                    Organization verification status: {data.organization.verification_status}
                  </p>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                    Submit your CIN / GSTIN / DPIIT reference so a MAstry admin verifies your employer account before posting public jobs.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/recruiter/company/verification" className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white">
                    Submit Verification
                  </Link>
                  <Link href="/recruiter/company" className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-bold">
                    Company Profile
                  </Link>
                </div>
              </div>
            </Card>
          )}

          {/* Recruiter Copilot Hero Banner */}
          <RoleHeroBanner
            eyebrow="MAstry Recruit"
            title={`Welcome back, ${data.organization.name}`}
            description="Manage verified requisitions, screen matched student resumes, move candidates through stages, and schedule interviews."
            primaryCta={{ label: "+ Post New Job", href: "/recruiter/jobs/create" }}
            secondaryCta={{ label: "Open Pipeline", href: "/recruiter/pipeline" }}
            badgeIcon={<BriefcaseBusiness size={38} strokeWidth={1.8} />}
            badgeLabel="HIRING"
            quickActions={[
              { label: "My Jobs", href: "/recruiter/jobs", icon: <ClipboardList size={14} /> },
              { label: "Applicants", href: "/recruiter/applicants", icon: <Users size={14} /> },
              { label: "Interviews", href: "/recruiter/interviews", icon: <CalendarDays size={14} /> },
              { label: "Analytics", href: "/recruiter/analytics", icon: <BarChart3 size={14} /> },
            ]}
          />

          {/* Job Overview 4 KPI Tiles matching mockup */}
          <div>
            <h2 className="mb-3 text-base font-extrabold tracking-tight">Job Overview</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Link href="/recruiter/jobs" className="block">
                <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0056C8]">
                    <BriefcaseBusiness size={22} />
                  </div>
                  <div>
                    <div className="tabular-nums text-2xl font-extrabold">{data.active_jobs}</div>
                    <div className="text-xs font-semibold text-[var(--mastry-muted)]">Active Jobs</div>
                  </div>
                </Card>
              </Link>

              <Link href="/recruiter/applicants" className="block">
                <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0297ED]">
                    <Users size={22} />
                  </div>
                  <div>
                    <div className="tabular-nums text-2xl font-extrabold">{data.total_applications}</div>
                    <div className="text-xs font-semibold text-[var(--mastry-muted)]">Total Applicants</div>
                  </div>
                </Card>
              </Link>

              <Link href="/recruiter/pipeline" className="block">
                <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#138A62]/12 text-[#138A62]">
                    <CheckCircle2 size={22} />
                  </div>
                  <div>
                    <div className="tabular-nums text-2xl font-extrabold">{data.shortlisted}</div>
                    <div className="text-xs font-semibold text-[var(--mastry-muted)]">Shortlisted</div>
                  </div>
                </Card>
              </Link>

              <Link href="/recruiter/pipeline" className="block">
                <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6E5] text-[#C47A13]">
                    <Award size={22} />
                  </div>
                  <div>
                    <div className="tabular-nums text-2xl font-extrabold">{data.selected}</div>
                    <div className="text-xs font-semibold text-[var(--mastry-muted)]">Hired</div>
                  </div>
                </Card>
              </Link>
            </div>
          </div>

          {/* Split Workspace: Recent Applicants + Jobs (Left 2 cols) & Pipeline / Interviews / Company (Right col) */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Recent Applicants</h3>
                  <Link href="/recruiter/applicants" className="text-xs font-bold text-[#0056C8] hover:underline">
                    View All →
                  </Link>
                </div>

                {applicants.length === 0 ? (
                  <EmptyState
                    title="No applicants received yet"
                    description={
                      isVerified
                        ? "Publish a verified job posting so matched students can submit tailored resumes."
                        : "Once your organization is verified and publishes openings, candidate applications appear here."
                    }
                    action={
                      <Link
                        href={isVerified ? "/recruiter/jobs/create" : "/recruiter/company/verification"}
                        className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white"
                      >
                        {isVerified ? "+ Post New Job" : "Verify Organization"}
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-2.5">
                    {applicants.slice(0, 6).map((app) => (
                      <Link
                        key={app.id}
                        href={`/recruiter/candidates/${app.candidate_id}?applicationId=${app.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5 transition hover:border-[#0056C8]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#031B4E] to-[#0056C8] text-xs font-extrabold text-white">
                            {(app.candidate_name || "C")[0].toUpperCase()}
                          </div>
                          <div>
                            <div className="text-sm font-extrabold">{app.candidate_name}</div>
                            <div className="text-xs text-[var(--mastry-muted)]">
                              {app.headline || app.job_title} · {app.job_title}
                            </div>
                          </div>
                        </div>
                        <StatusBadge status={app.status} />
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold">Recent Job Requisitions</h3>
                    <p className="text-xs text-[var(--mastry-muted)]">
                      {data.total_jobs} total postings · {data.active_jobs} live
                    </p>
                  </div>
                  <Link
                    href="/recruiter/jobs/create"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#031B4E]"
                  >
                    <Plus size={14} /> Post New Job
                  </Link>
                </div>

                {data.jobs.length === 0 ? (
                  <p className="text-sm text-[var(--mastry-muted)]">No job postings created yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.jobs.slice(0, 5).map((job) => (
                      <div
                        key={job.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5 sm:flex-row sm:items-center"
                      >
                        <div>
                          <Link href={`/recruiter/jobs/${job.id}`} className="text-sm font-extrabold hover:text-[#0056C8]">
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
                            className="rounded-lg border border-[var(--mastry-border)] px-3 py-1 text-xs font-bold hover:border-[#0056C8]"
                          >
                            Applicants
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Right Column */}
            <div className="space-y-4">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Pipeline Health</h3>
                  <TrendingUp size={16} className="text-[#0056C8]" />
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--mastry-muted)]">Shortlisted</span>
                    <span className="tabular-nums font-bold">{data.shortlisted}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--mastry-muted)]">Interviews Scheduled</span>
                    <span className="tabular-nums font-bold">{data.interviews}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--mastry-muted)]">Offers / Selected</span>
                    <span className="tabular-nums font-bold text-[#138A62]">{data.selected}</span>
                  </div>
                </div>
                <Link
                  href="/recruiter/pipeline"
                  className="block rounded-xl bg-[#EFF8FF] py-2 text-center text-xs font-bold text-[#0056C8] hover:bg-[#0056C8] hover:text-white"
                >
                  Manage Kanban Pipeline →
                </Link>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Upcoming Interviews</h3>
                  <Link href="/recruiter/interviews" className="text-xs font-bold text-[#0056C8] hover:underline">
                    Schedule
                  </Link>
                </div>
                {interviews.length === 0 ? (
                  <p className="text-xs text-[var(--mastry-muted)]">
                    No interviews scheduled yet. Shortlist an applicant to schedule rounds.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {interviews.slice(0, 3).map((iv) => (
                      <div key={iv.id} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)]/60 p-3">
                        <div className="text-xs font-bold text-[#0056C8]">{iv.title}</div>
                        <div className="mt-0.5 text-sm font-bold">{iv.candidate_name}</div>
                        <div className="text-xs text-[var(--mastry-muted)]">
                          {iv.job_title} · {new Date(iv.scheduled_at).toLocaleDateString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Organization Trust</h3>
                  <Building2 size={16} className="text-[#0056C8]" />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--mastry-muted)]">Verification</span>
                  <StatusBadge status={data.organization.verification_status} />
                </div>
                <Link href="/recruiter/team" className="block pt-1 text-xs font-bold text-[#0056C8] hover:underline">
                  Manage Recruiting Team →
                </Link>
              </Card>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
