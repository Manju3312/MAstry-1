"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminJob {
  id: string;
  title: string;
  company_name: string;
  status: string;
  verification_status: string;
  city: string | null;
  work_mode: string;
}

export default function AdminJobsPage() {
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<AdminJob[]>("/admin/jobs");
      setJobs(data);
    } catch {
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, decision: "approve" | "reject") {
    try {
      await apiFetch(`/admin/jobs/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, note: `Admin job moderation: ${decision}` }),
      });
      await load();
    } catch {
      // handled cleanly
    }
  }

  return (
    <WorkspaceShell
      area="admin"
      title="Job Moderation & Fraud Defense"
      subtitle="Approve legitimate opportunities and block spam or unverified listings."
    >
      {loading ? (
        <LoadingBlock label="Loading job moderation list..." />
      ) : (
        <div className="grid gap-4">
          {jobs.map((j) => (
            <Card key={j.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold">{j.title}</h3>
                  <StatusBadge status={j.status} />
                  <StatusBadge status={j.verification_status} />
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  {j.company_name} • {j.city || "India"} • {j.work_mode}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void decide(j.id, "approve")}
                  className="rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Approve & Publish
                </button>
                <button
                  onClick={() => void decide(j.id, "reject")}
                  className="rounded-xl border border-[#D34E5B]/40 px-3 py-1.5 text-xs font-semibold text-[#D34E5B]"
                >
                  Reject / Takedown
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
