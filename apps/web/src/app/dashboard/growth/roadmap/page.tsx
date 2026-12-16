"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface GrowthData {
  skills: string[];
  recommended_skills: string[];
  roadmap: Array<{ stage: string; completed: boolean; detail: string }>;
}

const STAGE_ACTIONS: Record<number, { label: string; href: string }> = {
  0: { label: "Edit Profile", href: "/dashboard/profile/edit" },
  1: { label: "Upload Default Resume", href: "/dashboard/resume/upload" },
  2: { label: "Run AI Career Agent", href: "/dashboard/ai-agent" },
  3: { label: "Start Mock Interview", href: "/dashboard/interviews" },
};

export default function GrowthRoadmapPage() {
  const [data, setData] = useState<GrowthData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<GrowthData>("/profiles/me/growth")
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const doneCount = data ? data.roadmap.filter((s) => s.completed).length : 0;

  return (
    <WorkspaceShell
      area="student"
      title="Career Roadmap"
      subtitle="Step-by-step action plan from profile foundation to offer conversion."
    >
      <div className="mb-4">
        <Link href="/dashboard/growth" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Career Growth Overview
        </Link>
      </div>
      {loading ? (
        <LoadingBlock label="Loading roadmap..." />
      ) : !data ? null : (
        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Completion Progress</span>
              <span className="text-sm font-bold text-[#075BCC]">
                {doneCount} / {data.roadmap.length} milestones
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--mastry-bg)]">
              <div
                className="h-full rounded-full bg-[#075BCC] transition-all"
                style={{ width: `${Math.round((doneCount / Math.max(1, data.roadmap.length)) * 100)}%` }}
              />
            </div>
          </Card>

          {data.roadmap.map((step, idx) => (
            <Card key={step.stage} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold">{step.stage}</h3>
                  <StatusBadge status={step.completed ? "completed" : "pending"} />
                </div>
                <p className="mt-1 text-sm text-[var(--mastry-muted)]">{step.detail}</p>
              </div>
              {STAGE_ACTIONS[idx] && (
                <Link
                  href={STAGE_ACTIONS[idx].href}
                  className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
                >
                  {STAGE_ACTIONS[idx].label}
                </Link>
              )}
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
