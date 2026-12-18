"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Download, Sparkles } from "lucide-react";
import { ResumeTabs } from "@/components/ResumeTabs";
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
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([apiFetch<any[]>("/api/v1/resumes"), apiFetch<{ items: any[] }>("/api/v1/jobs?limit=30")])
      .then(([r, j]) => {
        setResumes(r);
        setJobs(j.items || []);
        if (r[0]) setResumeId(r[0].id);
        if (j.items?.[0]) setJobId(j.items[0].id);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load resumes or verified jobs."));
  }, []);

  async function generate() {
    if (!jobId) {
      setError("No verified company job is published yet. Ask a verified recruiter to post a job first.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const v = await apiFetch("/api/v1/resumes/tailor", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId, resume_id: resumeId || undefined }),
      });
      setVersion(v);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to build tailored resume.");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!version) return;
    setError("");
    try {
      const updated = await apiFetch(`/api/v1/resumes/versions/${version.id}/approve`, { method: "POST" });
      setVersion(updated);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to approve resume version.");
    }
  }

  async function download() {
    if (!version) return;
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/v1/resumes/versions/${version.id}/download`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Unable to download tailored resume.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${version.title}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Download failed.");
    }
  }

  return (
    <WorkspaceShell area="student" title="Resume Center" subtitle="Tailor your default resume per job description while keeping every fact accurate.">
      <div className="mx-auto max-w-4xl space-y-5">
        <ResumeTabs />

        <Card className="space-y-3">
          {error && <div className="rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-xs text-[#D34E5B]">{error}</div>}
          <div className="grid gap-3 sm:grid-cols-3">
            <select value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm text-[var(--mastry-text)]">
              {resumes.length === 0 ? <option value="">Profile baseline (upload resume for richer facts)</option> : resumes.map((r) => <option key={r.id} value={r.id}>{r.file_name}{r.is_default ? " (Default)" : ""}</option>)}
            </select>
            <select value={jobId} onChange={(e) => setJobId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm text-[var(--mastry-text)]">
              {jobs.length === 0 ? <option value="">No verified jobs published yet</option> : jobs.map((j) => <option key={j.id} value={j.id}>{j.title} — {j.company_name}</option>)}
            </select>
            <button type="button" onClick={() => void generate()} disabled={busy || !jobId} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-sm font-bold text-white hover:bg-[#031B4E] disabled:opacity-50">
              <Sparkles size={15} /> {busy ? "Building..." : "Build Tailored Resume"}
            </button>
          </div>
          {resumes.length === 0 && (
            <p className="text-xs text-[var(--mastry-muted)]">
              No uploaded master resume found. <Link href="/dashboard/resume/upload" className="font-semibold text-[#0056C8] underline">Upload your default resume →</Link>
            </p>
          )}
        </Card>

        {version && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-extrabold">{version.title}</h2>
                <p className="text-xs text-[var(--mastry-muted)]">ATS Score: {version.ats_score}/100</p>
              </div>
              <StatusBadge status={version.status} />
            </div>
            <pre className="max-h-96 overflow-auto rounded-xl bg-[#F5F8FF] p-4 text-xs whitespace-pre-wrap dark:bg-[#0B1730]">{version.content_markdown}</pre>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void download()} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold"><Download size={14} /> Download</button>
              <button type="button" onClick={() => void approve()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#138A62] px-4 py-2 text-xs font-bold text-white"><Check size={14} /> Approve Version</button>
            </div>
          </Card>
        )}
      </div>
    </WorkspaceShell>
  );
}
