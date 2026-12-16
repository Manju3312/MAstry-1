"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface MockSession {
  id: string;
  target_role: string;
  question: string;
  score: number;
  feedback: Record<string, string | number>;
  created_at: string;
}

export default function InterviewResultsPage() {
  const [sessions, setSessions] = useState<MockSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<MockSession[]>("/interviews/sessions")
      .then(setSessions)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load sessions."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="student"
      title="Mock Interview Results"
      subtitle="Review past practice scores, clarity feedback, and actionable improvements."
    >
      <div className="mb-4 flex justify-between">
        <Link href="/dashboard/interviews" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Start New Practice Session
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading interview history..." />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="No practice sessions yet"
          description="Complete your first AI mock interview response to track progress over time."
          action={
            <Link
              href="/dashboard/interviews"
              className="inline-block rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white"
            >
              Practice Now
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {sessions.map((s) => (
            <Card key={s.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#075BCC]">
                    {s.target_role}
                  </span>
                  <h3 className="mt-1 text-base font-bold">{s.question}</h3>
                </div>
                <span className="rounded-full bg-[#075BCC]/10 px-3 py-1 text-sm font-bold text-[#075BCC]">
                  {s.score}/100
                </span>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-[var(--mastry-muted)] sm:grid-cols-3">
                <div>Clarity: {String(s.feedback?.clarity ?? "-")}</div>
                <div>Evidence: {String(s.feedback?.evidence ?? "-")}</div>
                <div>Submitted: {new Date(s.created_at).toLocaleDateString()}</div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
