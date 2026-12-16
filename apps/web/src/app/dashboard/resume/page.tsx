"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bot, CheckCircle2, FileText, Sparkles, Upload } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function ResumeCenterPage() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [r, v] = await Promise.all([apiFetch<any[]>("/api/v1/resumes"), apiFetch<any[]>("/api/v1/resumes/versions")]);
      setResumes(r);
      setVersions(v);
    } catch {
      setResumes([]);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  async function makeDefault(id: string) {
    try {
      await apiFetch(`/api/v1/resumes/${id}/set-default`, { method: "POST" });
      await load();
    } catch {
      // handled by apiFetch or transient
    }
  }

  return (
    <WorkspaceShell area="student" title="Resume Center" subtitle="Preserve your default resume and generate job-specific tailored versions.">
      <div className="mb-5 flex flex-wrap gap-2">
        <Link href="/dashboard/resume/upload" className="inline-flex items-center gap-1.5 rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white"><Upload size={14} /> Upload Resume</Link>
        <Link href="/dashboard/resume/builder" className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-bold"><Sparkles size={14} /> Job-Specific Builder</Link>
        <Link href="/dashboard/resume/analyzer" className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-bold"><FileText size={14} /> ATS Analyzer</Link>
        <Link href="/dashboard/resume/versions" className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-bold">Versions ({versions.length})</Link>
      </div>

      {loading ? <LoadingBlock /> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="font-bold">Uploaded Resumes</h2>
            <div className="mt-4 space-y-3">
              {resumes.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">{r.file_name}</div>
                    <div className="text-xs text-[var(--mastry-muted)]">{r.is_default ? "Default Master Resume" : "Uploaded Resume"} · {r.parsed_status}</div>
                  </div>
                  {r.is_default ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/12 px-2.5 py-1 text-xs font-bold text-[#138A62]"><CheckCircle2 size={12} /> Default</span>
                  ) : (
                    <button type="button" onClick={() => void makeDefault(r.id)} className="rounded-lg border border-[var(--mastry-border)] px-3 py-1 text-xs font-semibold hover:border-[#075BCC]">Set Default</button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="font-bold">Recent Tailored Versions</h2>
            <div className="mt-4 space-y-3">
              {versions.length === 0 ? (
                <p className="text-sm text-[var(--mastry-muted)]">No tailored versions yet. Open Job-Specific Builder or AI Career Agent.</p>
              ) : (
                versions.slice(0, 5).map((v) => (
                  <div key={v.id} className="rounded-xl border border-[var(--mastry-border)] p-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold">{v.title}</div>
                      <span className="rounded-full bg-[#EFF8FF] px-2 py-0.5 text-xs font-bold text-[#075BCC]">ATS {v.ats_score}%</span>
                    </div>
                    <div className="mt-1 text-xs text-[var(--mastry-muted)]">{v.company_name || "General"} · Status: {v.status}</div>
                  </div>
                ))
              )}
              <Link href="/dashboard/ai-agent" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#075BCC]"><Bot size={14} /> Let AI Career Agent tailor across jobs →</Link>
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
