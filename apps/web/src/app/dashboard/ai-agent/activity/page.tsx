"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function AgentActivityPage() {
  const [runs, setRuns] = useState<any[]>([]);
  useEffect(() => {
    apiFetch<any[]>("/api/v1/agent/runs").then(setRuns).catch(() => setRuns([]));
  }, []);

  return (
    <WorkspaceShell area="student" title="AI Career Agent Activity" subtitle="Run history, checkpoints, and tool execution logs.">
      <div className="space-y-3">
        {runs.map((r) => (
          <Link key={r.id} href={`/dashboard/ai-agent/runs/${r.id}`} className="block">
            <Card className="flex items-center justify-between hover:border-[#075BCC]">
              <div>
                <div className="text-sm font-bold">{r.prompt}</div>
                <div className="text-xs text-[var(--mastry-muted)]">{new Date(r.started_at).toLocaleString()} · {r.approvals?.length || 0} prepared</div>
              </div>
              <StatusBadge status={r.status} />
            </Card>
          </Link>
        ))}
      </div>
    </WorkspaceShell>
  );
}
