"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AnalyticsData {
  total_jobs: number;
  total_applications: number;
  stages: Record<string, number>;
  per_job: Array<{ job_id: string; title: string; status: string; applications: number; shortlisted: number }>;
}

export default function RecruiterAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<AnalyticsData>("/recruiter/analytics")
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load analytics."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="recruiter"
      title="Recruitment Analytics"
      subtitle="Conversion funnel across submitted, shortlisted, interview, and hired candidates."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Computing funnel metrics..." />
      ) : !data ? null : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Total Requisitions</p>
              <p className="mt-2 text-2xl font-extrabold">{data.total_jobs}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Total Applications</p>
              <p className="mt-2 text-2xl font-extrabold">{data.total_applications}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Shortlisted</p>
              <p className="mt-2 text-2xl font-extrabold">{data.stages.shortlisted ?? 0}</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--mastry-muted)]">Selected Offers</p>
              <p className="mt-2 text-2xl font-extrabold">{data.stages.selected ?? 0}</p>
            </Card>
          </div>

          <Card>
            <h2 className="mb-4 text-base font-bold">Stage Funnel Distribution</h2>
            <div className="space-y-3">
              {Object.entries(data.stages).map(([stage, count]) => {
                const pct = data.total_applications > 0 ? Math.round((count / data.total_applications) * 100) : 0;
                return (
                  <div key={stage}>
                    <div className="mb-1 flex justify-between text-xs font-semibold capitalize">
                      <span>{stage.replaceAll("_", " ")}</span>
                      <span>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--mastry-bg)]">
                      <div className="h-2 rounded-full bg-[#075BCC]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-bold">Performance per Job</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--mastry-border)] text-xs text-[var(--mastry-muted)]">
                    <th className="py-2">Job Title</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Applications</th>
                    <th className="py-2">Shortlisted+</th>
                  </tr>
                </thead>
                <tbody>
                  {data.per_job.map((j) => (
                    <tr key={j.job_id} className="border-b border-[var(--mastry-border)]">
                      <td className="py-2.5 font-semibold">{j.title}</td>
                      <td className="py-2.5">
                        <StatusBadge status={j.status} />
                      </td>
                      <td className="py-2.5">{j.applications}</td>
                      <td className="py-2.5">{j.shortlisted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
