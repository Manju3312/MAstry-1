"use client";

import { useEffect, useState } from "react";
import { ResumeTabs } from "@/components/ResumeTabs";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function ResumeAnalyzerPage() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [jobId, setJobId] = useState("");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([apiFetch<any[]>("/api/v1/resumes"), apiFetch<{ items: any[] }>("/api/v1/jobs?limit=30")])
      .then(([r, j]) => {
        setResumes(r);
        setJobs(j.items || []);
        if (r[0]) setResumeId(r[0].id);
        if (j.items?.[0]) setJobId(j.items[0].id);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load resumes or jobs."));
  }, []);

  async function analyze() {
    if (!resumeId || !jobId) {
      setError("Upload a default resume and ensure a verified job is selected.");
      return;
    }
    setError("");
    try {
      const res = await apiFetch(`/api/v1/resumes/${resumeId}/analyze/${jobId}`, { method: "POST" });
      setResult(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
    }
  }

  return (
    <WorkspaceShell area="student" title="Resume Center" subtitle="Check your default resume compatibility against any job description.">
      <div className="mx-auto max-w-4xl space-y-5">
        <ResumeTabs />

        <Card className="space-y-3">
          {error && <div className="rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-xs text-[#D34E5B]">{error}</div>}
          <div className="grid gap-3 sm:grid-cols-3">
            <select value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm text-[var(--mastry-text)]">
              {resumes.length === 0 ? <option value="">No uploaded resume</option> : resumes.map((r) => <option key={r.id} value={r.id}>{r.file_name}</option>)}
            </select>
            <select value={jobId} onChange={(e) => setJobId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm text-[var(--mastry-text)]">
              {jobs.length === 0 ? <option value="">No verified jobs published yet</option> : jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
            <button type="button" onClick={() => void analyze()} disabled={!resumeId || !jobId} className="rounded-xl bg-[#0056C8] px-4 py-2 text-sm font-bold text-white hover:bg-[#031B4E] disabled:opacity-50">
              Run ATS Analysis
            </button>
          </div>
        </Card>

        {result && (
          <Card className="space-y-4">
            <div className="tabular-nums text-3xl font-extrabold text-[#0056C8]">
              {result.score}/100 <span className="text-base font-bold text-[var(--mastry-muted)]">({result.label})</span>
            </div>
            <div>
              <div className="text-xs font-bold uppercase text-[#138A62]">Matched Keywords</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(result.matched_keywords || []).map((k: string) => <span key={k} className="rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-semibold text-[#138A62]">{k}</span>)}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase text-[#C47A13]">Missing Keywords</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(result.missing_keywords || []).map((k: string) => <span key={k} className="rounded-full bg-[#C47A13]/12 px-2.5 py-0.5 text-xs font-semibold text-[#C47A13]">{k}</span>)}
              </div>
            </div>
          </Card>
        )}
      </div>
    </WorkspaceShell>
  );
}
