"use client";

import { useEffect, useState } from "react";
import { Check, Download, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Primitives";
import { API_BASE, apiFetch, getToken } from "@/lib/api";

export default function ResumeBuilderPage() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [jobId, setJobId] = useState("");
  const [version, setVersion] = useState<any>(null);
  const [busy, setBusy] = useState(false);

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

  async function generate() {
    if (!jobId) return;
    setBusy(true);
    try {
      const v = await apiFetch("/api/v1/resumes/tailor", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId, resume_id: resumeId || undefined }),
      });
      setVersion(v);
    } catch {
      // ignore or handle cleanly
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!version) return;
    try {
      const updated = await apiFetch(`/api/v1/resumes/versions/${version.id}/approve`, { method: "POST" });
      setVersion(updated);
    } catch {
      // ignore
    }
  }

  async function download() {
    if (!version) return;
    const res = await fetch(`${API_BASE}/api/v1/resumes/versions/${version.id}/download`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${version.title}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <WorkspaceShell area="student" title="Job-Specific Resume Builder" subtitle="Tailor your default resume per job description while keeping every fact accurate.">
      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <select value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
            {resumes.map((r) => <option key={r.id} value={r.id}>{r.file_name}{r.is_default ? " (Default)" : ""}</option>)}
          </select>
          <select value={jobId} onChange={(e) => setJobId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} — {j.company_name}</option>)}
          </select>
          <button type="button" onClick={() => void generate()} disabled={busy} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-bold text-white">
            <Sparkles size={15} /> {busy ? "Building..." : "Build Tailored Resume"}
          </button>
        </div>
      </Card>

      {version && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold">{version.title}</h2>
              <p className="text-xs text-[var(--mastry-muted)]">ATS Score: {version.ats_score}/100</p>
            </div>
            <StatusBadge status={version.status} />
          </div>
          <pre className="max-h-96 overflow-auto rounded-xl bg-[var(--mastry-bg)] p-4 text-xs whitespace-pre-wrap">{version.content_markdown}</pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void download()} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold"><Download size={14} /> Download</button>
            <button type="button" onClick={() => void approve()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#138A62] px-4 py-2 text-xs font-bold text-white"><Check size={14} /> Approve Version</button>
          </div>
        </Card>
      )}
    </WorkspaceShell>
  );
}
