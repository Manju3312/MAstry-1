"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bot, BriefcaseBusiness, CheckCircle2, ClipboardList, FileText, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function StudentDashboardPage() {
  const [profile, setProfile] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<any>("/api/v1/profiles/me").catch(() => null),
      apiFetch<{ items: any[] }>("/api/v1/jobs?limit=4").catch(() => ({ items: [] })),
      apiFetch<any[]>("/api/v1/applications").catch(() => []),
    ])
      .then(([p, j, a]) => {
        setProfile(p);
        setJobs(j.items || []);
        setApps(a || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell area="student" title="Career Dashboard" subtitle="Your profile readiness, AI Career Agent, recommended jobs, and applications.">
      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="text-xs font-semibold text-[var(--mastry-muted)]">Profile Progress</div>
              <div className="mt-1 text-2xl font-extrabold text-[#075BCC]">{profile?.completion_percent ?? 0}%</div>
              <Link href="/dashboard/profile/edit" className="mt-2 inline-block text-xs font-semibold text-[#075BCC]">Complete profile →</Link>
            </Card>
            <Card>
              <div className="text-xs font-semibold text-[var(--mastry-muted)]">Default Resume</div>
              <div className="mt-1 truncate text-sm font-bold">{profile?.default_resume?.file_name || "Not uploaded"}</div>
              <Link href="/dashboard/resume" className="mt-2 inline-block text-xs font-semibold text-[#075BCC]">Manage resumes →</Link>
            </Card>
            <Card>
              <div className="text-xs font-semibold text-[var(--mastry-muted)]">Applications</div>
              <div className="mt-1 text-2xl font-extrabold text-[#138A62]">{apps.length}</div>
              <Link href="/dashboard/applications" className="mt-2 inline-block text-xs font-semibold text-[#075BCC]">Track passport →</Link>
            </Card>
            <Card className="bg-gradient-to-br from-[#071B4B] to-[#075BCC] text-white">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#DFF2FF]"><Bot size={14} /> AI Career Agent</div>
              <div className="mt-1 text-sm font-bold">Tailor &amp; Prepare Applications</div>
              <Link href="/dashboard/ai-agent" className="mt-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#071B4B]">
                <Sparkles size={13} /> Open Agent
              </Link>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="font-bold">Recommended Verified Jobs</h2>
                <Link href="/dashboard/jobs" className="text-xs font-semibold text-[#075BCC]">Browse all →</Link>
              </div>
              <div className="mt-4 space-y-3">
                {jobs.map((j) => (
                  <div key={j.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3">
                    <div className="min-w-0">
                      <Link href={`/dashboard/jobs/${j.id}`} className="block truncate text-sm font-bold hover:text-[#075BCC]">{j.title}</Link>
                      <div className="text-xs text-[var(--mastry-muted)]">{j.company_name} · {j.city || j.work_mode}</div>
                    </div>
                    <Link href={`/dashboard/ai-agent?jobId=${j.id}`} className="shrink-0 rounded-lg bg-[#EFF8FF] px-3 py-1.5 text-xs font-bold text-[#075BCC]">
                      Tailor AI
                    </Link>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <h2 className="font-bold">Recent Applications</h2>
                <Link href="/dashboard/applications" className="text-xs font-semibold text-[#075BCC]">View all →</Link>
              </div>
              <div className="mt-4 space-y-3">
                {apps.length === 0 ? (
                  <p className="text-sm text-[var(--mastry-muted)]">No applications submitted yet. Use AI Career Agent or Jobs Marketplace to apply.</p>
                ) : (
                  apps.slice(0, 4).map((a) => (
                    <Link key={a.id} href={`/dashboard/applications/${a.id}`} className="flex items-center justify-between rounded-xl border border-[var(--mastry-border)] p-3 hover:border-[#075BCC]">
                      <div>
                        <div className="text-sm font-bold">{a.job_title}</div>
                        <div className="text-xs text-[var(--mastry-muted)]">{a.company_name}</div>
                      </div>
                      <StatusBadge status={a.status} />
                    </Link>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
