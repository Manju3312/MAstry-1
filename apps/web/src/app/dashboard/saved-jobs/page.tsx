"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function SavedJobsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    apiFetch<any[]>("/api/v1/saved-jobs").then(setItems).catch(() => setItems([])).finally(() => setLoading(false));
  }
  useEffect(() => { void load(); }, []);

  return (
    <WorkspaceShell area="student" title="Saved Jobs" subtitle="Bookmarked roles ready for AI tailoring and application.">
      {loading ? <LoadingBlock /> : items.length === 0 ? (
        <EmptyState title="No saved jobs" description="Save interesting roles from the Jobs Marketplace." action={<Link href="/dashboard/jobs" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white">Browse Jobs</Link>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((j) => (
            <Card key={j.id} className="flex items-center justify-between">
              <div>
                <Link href={`/dashboard/jobs/${j.id}`} className="font-bold hover:text-[#075BCC]">{j.title}</Link>
                <p className="text-xs text-[var(--mastry-muted)]">{j.company_name} · {j.city || j.work_mode}</p>
              </div>
              <Link href={`/dashboard/ai-agent?jobId=${j.id}`} className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-bold text-white">Tailor AI</Link>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
