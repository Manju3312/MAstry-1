"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface GrowthData {
  stream?: string;
  stream_guidance?: string;
  skills: string[];
  recommended_skills: string[];
  roadmap: Array<{ stage: string; completed: boolean; detail: string }>;
}

export default function CareerGrowthPage() {
  const [data, setData] = useState<GrowthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<GrowthData>("/profiles/me/growth")
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load growth roadmap."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="student"
      title="Career Growth"
      subtitle="Track career milestones, close high-impact skill gaps, and level up interview readiness."
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <Link
          href="/dashboard/growth/roadmap"
          className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white"
        >
          View Detailed Roadmap
        </Link>
        <Link
          href="/dashboard/growth/skills"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
        >
          Manage Skills Matrix
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Calculating career progression..." />
      ) : !data ? null : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <div className="mb-3">
              {data.stream && (
                <span className="inline-block rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-bold text-[#075BCC]">
                  {data.stream}
                </span>
              )}
              <h2 className="mt-2 text-base font-bold">4-Stage Placement Readiness</h2>
              {data.stream_guidance && <p className="mt-1 text-xs text-[var(--mastry-muted)]">{data.stream_guidance}</p>}
            </div>
            <div className="mt-4 space-y-3">
              {data.roadmap.map((step) => (
                <div
                  key={step.stage}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3.5"
                >
                  <div>
                    <h3 className="text-sm font-bold">{step.stage}</h3>
                    <p className="mt-0.5 text-xs text-[var(--mastry-muted)]">{step.detail}</p>
                  </div>
                  <StatusBadge status={step.completed ? "completed" : "pending"} />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-bold">Skill Inventory & High-Value Gaps</h2>
            <p className="mt-1 text-xs text-[var(--mastry-muted)]">
              Verified skills on your profile ({data.skills.length})
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {data.skills.length === 0 ? (
                <span className="text-xs text-[var(--mastry-muted)]">No skills added yet.</span>
              ) : (
                data.skills.map((s) => (
                  <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">
                    {s}
                  </span>
                ))
              )}
            </div>
            <p className="mt-5 text-xs font-bold uppercase tracking-wide text-[var(--mastry-muted)]">
              Recommended Next Skills
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {data.recommended_skills.map((s) => (
                <span
                  key={s}
                  className="rounded-full border border-[var(--mastry-border)] px-3 py-1 text-xs font-medium text-[var(--mastry-text)]"
                >
                  + {s}
                </span>
              ))}
            </div>
            <Link
              href="/dashboard/growth/skills"
              className="mt-5 inline-block text-xs font-semibold text-[#075BCC] hover:underline"
            >
              Add recommended skills to profile →
            </Link>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
