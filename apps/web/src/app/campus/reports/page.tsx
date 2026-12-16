"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CampusReport {
  total_invited: number;
  consented_students: number;
  campaigns_count: number;
  branch_distribution: Record<string, number>;
}

export default function CampusReportsPage() {
  const [report, setReport] = useState<CampusReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<CampusReport>("/campus/reports")
      .then(setReport)
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="campus"
      title="Placement & Readiness Analytics"
      subtitle="Aggregated campus cohort metrics across consenting student cohorts."
    >
      {loading ? (
        <LoadingBlock label="Compiling campus placement metrics..." />
      ) : !report ? null : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Invited Students</p>
              <p className="mt-2 text-2xl font-extrabold">{report.total_invited}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Consented Roster</p>
              <p className="mt-2 text-2xl font-extrabold">{report.consented_students}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Active Campaigns</p>
              <p className="mt-2 text-2xl font-extrabold">{report.campaigns_count}</p>
            </Card>
          </div>

          <Card>
            <h2 className="mb-3 text-base font-bold">Branch Distribution (Consented Students)</h2>
            {Object.keys(report.branch_distribution).length === 0 ? (
              <p className="text-sm text-[var(--mastry-muted)]">No consented student records yet.</p>
            ) : (
              <div className="space-y-2">
                {Object.entries(report.branch_distribution).map(([branch, count]) => (
                  <div key={branch} className="flex items-center justify-between rounded-xl bg-[var(--mastry-bg)] px-4 py-2.5 text-sm">
                    <span className="font-semibold">{branch}</span>
                    <span className="font-bold text-[#075BCC]">{count} students</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
