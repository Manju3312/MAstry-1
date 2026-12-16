"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ApplicantRow {
  id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  status: string;
}

const STAGES = ["submitted", "under_review", "shortlisted", "assessment", "interview", "selected", "rejected"];

export default function RecruiterPipelinePage() {
  const [rows, setRows] = useState<ApplicantRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<ApplicantRow[]>("/recruiter/applicants");
      setRows(data);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function move(appId: string, status: string) {
    try {
      await apiFetch(`/recruiter/applications/${appId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch {
      // handled cleanly
    }
  }

  return (
    <WorkspaceShell
      area="recruiter"
      title="Hiring Pipeline Board"
      subtitle="Move active candidates across screening, assessment, interview, and final offer stages."
    >
      {loading ? (
        <LoadingBlock label="Building hiring pipeline..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STAGES.slice(0, 4).concat(["interview", "selected"]).map((stage) => {
            const stageRows = rows.filter((r) => r.status === stage);
            return (
              <Card key={stage} className="space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--mastry-border)] pb-2">
                  <StatusBadge status={stage} />
                  <span className="text-xs font-bold text-[var(--mastry-muted)]">{stageRows.length}</span>
                </div>
                {stageRows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--mastry-muted)]">Empty stage</p>
                ) : (
                  stageRows.map((a) => (
                    <div key={a.id} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3">
                      <Link href={`/recruiter/candidates/${a.id}`} className="text-sm font-bold hover:text-[#075BCC]">
                        {a.candidate_name}
                      </Link>
                      <p className="text-xs text-[var(--mastry-muted)]">{a.job_title}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {stage !== "shortlisted" && (
                          <button
                            onClick={() => void move(a.id, "shortlisted")}
                            className="rounded bg-[#075BCC]/10 px-2 py-0.5 text-[11px] font-semibold text-[#075BCC]"
                          >
                            Shortlist
                          </button>
                        )}
                        {stage !== "interview" && (
                          <button
                            onClick={() => void move(a.id, "interview")}
                            className="rounded bg-[#C47A13]/12 px-2 py-0.5 text-[11px] font-semibold text-[#C47A13]"
                          >
                            Interview
                          </button>
                        )}
                        {stage !== "selected" && (
                          <button
                            onClick={() => void move(a.id, "selected")}
                            className="rounded bg-[#138A62]/12 px-2 py-0.5 text-[11px] font-semibold text-[#138A62]"
                          >
                            Select
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </Card>
            );
          })}
        </div>
      )}
    </WorkspaceShell>
  );
}
