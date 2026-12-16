"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminOverview {
  users: number;
  organizations: number;
  pending_verifications: number;
  pending_jobs: number;
  published_jobs: number;
  applications: number;
  communities: number;
  open_reports: number;
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<AdminOverview>("/admin/overview")
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load admin telemetry."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="admin"
      title="Platform Governance & Operations"
      subtitle="Privileged moderation, organization verification, billing plans, and audit trails."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading platform governance overview..." />
      ) : !data ? null : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Registered Users", value: data.users, href: "/admin/users" },
              { label: "Pending Verifications", value: data.pending_verifications, href: "/admin/verification" },
              { label: "Pending Jobs", value: data.pending_jobs, href: "/admin/jobs" },
              { label: "Open Moderation Reports", value: data.open_reports, href: "/admin/reports" },
              { label: "Organizations", value: data.organizations, href: "/admin/organizations" },
              { label: "Published Verified Jobs", value: data.published_jobs, href: "/admin/jobs" },
              { label: "Total Applications", value: data.applications, href: "/admin/audit-logs" },
              { label: "Communities", value: data.communities, href: "/admin/communities" },
            ].map((item) => (
              <Link key={item.label} href={item.href}>
                <Card className="transition hover:border-[#075BCC]">
                  <p className="text-xs font-semibold text-[var(--mastry-muted)]">{item.label}</p>
                  <p className="mt-2 text-2xl font-extrabold">{item.value}</p>
                </Card>
              </Link>
            ))}
          </div>

          <Card className="flex flex-wrap gap-3">
            <Link href="/admin/verification" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
              Review Pending Verifications
            </Link>
            <Link href="/admin/jobs" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold">
              Moderate Job Submissions
            </Link>
            <Link href="/admin/audit-logs" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold">
              Inspect Audit Logs
            </Link>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
