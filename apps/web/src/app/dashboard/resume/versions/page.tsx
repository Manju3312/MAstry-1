"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function ResumeVersionsPage() {
  const [versions, setVersions] = useState<any[]>([]);
  useEffect(() => {
    apiFetch<any[]>("/api/v1/resumes/versions").then(setVersions).catch(() => setVersions([]));
  }, []);

  return (
    <WorkspaceShell area="student" title="Resume Versions & Comparison" subtitle="Compare tailored versions generated from your default resume.">
      <div className="space-y-4">
        {versions.map((v) => (
          <Card key={v.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">{v.title}</h2>
              <StatusBadge status={v.status} />
            </div>
            <p className="text-xs text-[var(--mastry-muted)]">ATS Score: {v.ats_score}% · Template: {v.template_name}</p>
            <ul className="list-disc pl-5 text-xs text-[var(--mastry-muted)]">
              {(v.diff_notes || []).map((d: any, i: number) => <li key={i}><b>{d.section}:</b> {d.change}</li>)}
            </ul>
          </Card>
        ))}
      </div>
    </WorkspaceShell>
  );
}
