"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface VerifiedJob {
  id: string;
  title: string;
  company_name: string;
  city: string | null;
  work_mode: string;
  employment_type: string;
}

export default function CampusOpportunitiesPage() {
  const [jobs, setJobs] = useState<VerifiedJob[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: VerifiedJob[] }>("/jobs")
      .then((res) => setJobs(res.items || []))
      .catch(() => setJobs([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="campus"
      title="Verified Employer Opportunities"
      subtitle="Curated internships and fresher openings suitable for graduating batches."
    >
      {loading ? (
        <LoadingBlock label="Fetching verified openings..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((j) => (
            <Card key={j.id}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold">{j.title}</h3>
                <StatusBadge status="verified" />
              </div>
              <p className="mt-1 text-sm text-[var(--mastry-muted)]">
                {j.company_name} • {j.city || "India"} • {j.work_mode} • {j.employment_type.replaceAll("_", " ")}
              </p>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
