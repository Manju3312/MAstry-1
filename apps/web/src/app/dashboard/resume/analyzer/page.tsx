"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function ResumeAnalyzerPage() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [jobId, setJobId] = useState("");
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    Promise.all([apiFetch<any[]>("/api/v1/resumes"), apiFetch<{ items: any[] }>("/api/v1/jobs?limit=30")])
      .then(([r, j]) => {
        setResumes(r);
        setJobs(j.items || []);
        if (r[0]) setResumeId(r[0].id);
        if (j.items?.[0]) setJobId(j.items[0].id);
      })
      .catch(() => undefined);
  }, []);

  async function analyze() {
    if (!resumeId || !jobId) return;
    try {
      const res = await apiFetch(`/api/v1/resumes/${resumeId}/analyze/${jobId}`, { method: "POST" });
      setResult(res);
    } catch {
      // ignore
    }
  }

  return (
    <WorkspaceShell area="student" title="ATS Keyword Analyzer" subtitle="Check your default resume compatibility against any job description.">
      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <select value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
            {resumes.map((r) => <option key={r.id} value={r.id}>{r.file_name}</option>)}
          </select>
          <select value={jobId} onChange={(e) => setJobId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
          <button type="button" onClick={() => void analyze()} className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-bold text-white">Run ATS Analysis</button>
        </div>
      </Card>
      {result && (
        <Card className="space-y-4">
          <div className="text-3xl font-extrabold text-[#075BCC]">{result.score}/100 <span className="text-base font-bold text-[var(--mastry-muted)]">({result.label})</span></div>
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
    </WorkspaceShell>
  );
}
