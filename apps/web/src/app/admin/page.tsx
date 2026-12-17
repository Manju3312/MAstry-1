"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BriefcaseBusiness,
  Building2,
  Check,
  ClipboardList,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  Card,
  LoadingBlock,
  RoleHeroBanner,
  StatusBadge,
} from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminOverview {
  users: number;
  students?: number;
  recruiters?: number;
  company_admins?: number;
  institution_admins?: number;
  organizations: number;
  pending_verifications: number;
  pending_company_verifications?: number;
  pending_institution_verifications?: number;
  pending_role_requests?: number;
  pending_profile_verifications?: number;
  pending_jobs: number;
  published_jobs: number;
  suspended_accounts?: number;
  applications: number;
  communities: number;
  open_reports: number;
}

interface AdminOrg {
  id: string;
  kind: string;
  name: string;
  official_email: string | null;
  verification_status: string;
}

interface AdminJob {
  id: string;
  title: string;
  company_name: string;
  status: string;
  verification_status: string;
  city: string | null;
  work_mode: string;
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    setLoading(true);
    try {
      const [ov, o, j] = await Promise.all([
        apiFetch<AdminOverview>("/admin/overview"),
        apiFetch<AdminOrg[]>("/admin/organizations").catch(() => []),
        apiFetch<AdminJob[]>("/admin/jobs").catch(() => []),
      ]);
      setData(ov);
      setOrgs(o || []);
      setJobs(j || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load admin telemetry.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function decideOrg(id: string, decision: "approve" | "reject") {
    try {
      await apiFetch(`/admin/organizations/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, note: `Reviewed via Admin Overview` }),
      });
      setNotice(`Organization ${decision === "approve" ? "verified" : "rejected"}.`);
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Action failed.");
    }
  }

  async function decideJob(id: string, decision: "approve" | "reject") {
    try {
      await apiFetch(`/admin/jobs/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, note: `Reviewed via Admin Overview` }),
      });
      setNotice(`Job ${decision === "approve" ? "approved and published" : "rejected"}.`);
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Action failed.");
    }
  }

  const pendingOrgs = orgs.filter((o) => o.verification_status === "pending");
  const pendingJobs = jobs.filter((j) => j.status === "pending_review");

  return (
    <WorkspaceShell
      area="admin"
      title="Platform Governance & Operations"
      subtitle="Privileged moderation, organization verification, billing plans, and immutable audit trails."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-3 text-xs font-semibold text-[#138A62]">
          {notice}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading platform governance overview..." />
      ) : !data ? null : (
        <div className="space-y-6">
          <RoleHeroBanner
            eyebrow="MAstry Admin"
            title="Trust, Verification & Platform Safety"
            description="Every employer, institution, and job posting passes through privileged review and audit logging before reaching students."
            primaryCta={{ label: "Role Requests", href: "/admin/role-requests" }}
            secondaryCta={{ label: "Inspect Audit Logs", href: "/admin/audit-logs" }}
            badgeIcon={<ShieldCheck size={38} strokeWidth={1.8} />}
            badgeLabel="TRUST"
            quickActions={[
              { label: "Role Requests", href: "/admin/role-requests", icon: <Users size={14} /> },
              { label: "Profile Proofs", href: "/admin/profile-verifications", icon: <ShieldCheck size={14} /> },
              { label: "Company Proofs", href: "/admin/verification", icon: <Building2 size={14} /> },
              { label: "Job Approvals", href: "/admin/jobs", icon: <BriefcaseBusiness size={14} /> },
            ]}
          />

          {/* 4 Primary KPI Tiles + Secondary Ecosystem Metrics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/admin/users" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0056C8]">
                  <Users size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.users}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Registered Users</div>
                </div>
              </Card>
            </Link>

            <Link href="/admin/verification" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6E5] text-[#C47A13]">
                  <Building2 size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.pending_verifications}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Pending Orgs</div>
                </div>
              </Card>
            </Link>

            <Link href="/admin/jobs" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0297ED]">
                  <BriefcaseBusiness size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.pending_jobs}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Pending Jobs</div>
                </div>
              </Card>
            </Link>

            <Link href="/admin/reports" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D34E5B]/12 text-[#D34E5B]">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.open_reports}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Open Reports</div>
                </div>
              </Card>
            </Link>
          </div>

          {/* Role & Verification Queue Breakdown */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                label: "Pending Role Requests",
                value: data.pending_role_requests ?? 0,
                href: "/admin/role-requests",
              },
              {
                label: "Pending Student Proofs",
                value: data.pending_profile_verifications ?? 0,
                href: "/admin/profile-verifications",
              },
              {
                label: "Pending Companies",
                value: data.pending_company_verifications ?? data.pending_verifications,
                href: "/admin/verification",
              },
              {
                label: "Pending Institutions",
                value: data.pending_institution_verifications ?? 0,
                href: "/admin/institution-verifications",
              },
              {
                label: "Suspended Accounts",
                value: data.suspended_accounts ?? 0,
                href: "/admin/users",
              },
            ].map((item) => (
              <Link key={item.label} href={item.href}>
                <Card className="transition hover:border-[#0056C8]">
                  <p className="text-xs font-semibold text-[var(--mastry-muted)]">{item.label}</p>
                  <p className="tabular-nums mt-1.5 text-xl font-extrabold">{item.value}</p>
                </Card>
              </Link>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            {[
              { label: "Active Students", value: data.students ?? 0, href: "/admin/users" },
              { label: "Active Recruiters", value: data.recruiters ?? 0, href: "/admin/users" },
              { label: "Company Admins", value: data.company_admins ?? 0, href: "/admin/organizations" },
              { label: "Institution Admins", value: data.institution_admins ?? 0, href: "/admin/institution-verifications" },
            ].map((item) => (
              <Link key={item.label} href={item.href}>
                <Card className="transition hover:border-[#0056C8]">
                  <p className="text-xs font-semibold text-[var(--mastry-muted)]">{item.label}</p>
                  <p className="tabular-nums mt-1.5 text-xl font-extrabold">{item.value}</p>
                </Card>
              </Link>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            {[
              { label: "Total Organizations", value: data.organizations, href: "/admin/organizations" },
              { label: "Verified Published Jobs", value: data.published_jobs, href: "/admin/jobs" },
              { label: "Total Applications", value: data.applications, href: "/admin/audit-logs" },
              { label: "Active Communities", value: data.communities, href: "/admin/communities" },
            ].map((item) => (
              <Link key={item.label} href={item.href}>
                <Card className="transition hover:border-[#0056C8]">
                  <p className="text-xs font-semibold text-[var(--mastry-muted)]">{item.label}</p>
                  <p className="tabular-nums mt-1.5 text-xl font-extrabold">{item.value}</p>
                </Card>
              </Link>
            ))}
          </div>

          {/* Live Action Queues */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-extrabold">
                  <Building2 size={17} className="text-[#0056C8]" /> Organization Verification Queue ({pendingOrgs.length})
                </h2>
                <Link href="/admin/verification" className="text-xs font-bold text-[#0056C8] hover:underline">
                  Full Queue →
                </Link>
              </div>
              {pendingOrgs.length === 0 ? (
                <p className="text-sm text-[var(--mastry-muted)]">All submitted employer &amp; campus organizations are reviewed.</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingOrgs.slice(0, 5).map((org) => (
                    <div
                      key={org.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold">{org.name}</span>
                          <StatusBadge status={org.kind} />
                        </div>
                        <p className="text-xs text-[var(--mastry-muted)]">{org.official_email || "No official email"}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void decideOrg(org.id, "approve")}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          <Check size={13} /> Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => void decideOrg(org.id, "reject")}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#D34E5B] px-3 py-1.5 text-xs font-bold text-[#D34E5B]"
                        >
                          <X size={13} /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-extrabold">
                  <ClipboardList size={17} className="text-[#0056C8]" /> Job Moderation Queue ({pendingJobs.length})
                </h2>
                <Link href="/admin/jobs" className="text-xs font-bold text-[#0056C8] hover:underline">
                  All Jobs →
                </Link>
              </div>
              {pendingJobs.length === 0 ? (
                <p className="text-sm text-[var(--mastry-muted)]">No job submissions awaiting moderation.</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingJobs.slice(0, 5).map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5"
                    >
                      <div>
                        <div className="text-sm font-extrabold">{job.title}</div>
                        <p className="text-xs text-[var(--mastry-muted)]">
                          {job.company_name} · {job.city || job.work_mode}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void decideJob(job.id, "approve")}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          <Check size={13} /> Publish
                        </button>
                        <button
                          type="button"
                          onClick={() => void decideJob(job.id, "reject")}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#D34E5B] px-3 py-1.5 text-xs font-bold text-[#D34E5B]"
                        >
                          <X size={13} /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
