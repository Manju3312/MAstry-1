"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function AgentRunDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun] = useState<any>(null);
  useEffect(() => {
    apiFetch(`/api/v1/agent/runs/${id}`).then(setRun).catch(() => setRun(null));
  }, [id]);

  return (
    <WorkspaceShell area="student" title="Agent Run Details">
      {!run ? <LoadingBlock /> : (
        <div className="space-y-4">
          <Card className="flex items-center justify-between">
            <div><h2 className="font-bold">{run.prompt}</h2><p className="text-xs text-[var(--mastry-muted)]">Current step: {run.current_step}</p></div>
            <StatusBadge status={run.status} />
          </Card>
          <Card>
            <h3 className="font-bold">Tool Execution Audit</h3>
            <div className="mt-3 space-y-2 text-xs">
              {(run.tool_executions || []).map((t: any, i: number) => (
                <div key={i} className="flex justify-between rounded-lg border border-[var(--mastry-border)] p-2">
                  <span className="font-mono font-bold text-[#075BCC]">{t.tool_name}</span>
                  <span>{t.duration_ms}ms</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
