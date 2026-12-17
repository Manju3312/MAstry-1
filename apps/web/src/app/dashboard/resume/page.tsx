"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bot, CheckCircle2, FileText, Lock, Plus, Sparkles, Upload } from "lucide-react";
import { ResumeTabs } from "@/components/ResumeTabs";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function ResumeCenterPage() {
  const [resumes, setResumes] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [r, v] = await Promise.all([
        apiFetch<any[]>("/api/v1/resumes"),
        apiFetch<any[]>("/api/v1/resumes/versions"),
      ]);
      setResumes(r);
      setVersions(v);
    } catch {
      setResumes([]);
      setVersions([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function makeDefault(id: string) {
    try {
      await apiFetch(`/api/v1/resumes/${id}/set-default`, { method: "POST" });
      await load();
    } catch {
      // handled cleanly
    }
  }

  const defaultResume = resumes.find((r) => r.is_default) || resumes[0];
  const otherResumes = resumes.filter((r) => r.id !== defaultResume?.id);

  return (
    <WorkspaceShell
      area="student"
      title="Resume Center"
      subtitle="Build, analyze, and create job-specific tailored versions from your protected master resume."
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <ResumeTabs />

        {loading ? (
          <LoadingBlock label="Loading resumes & versions..." />
        ) : (
          <div className="space-y-5">
            {defaultResume ? (
              <Card className="border-[#0056C8]/20 bg-[#F5F8FF] dark:bg-[#132852]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#0056C8] shadow-xs">
                      <FileText size={20} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold">{defaultResume.file_name}</h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62]">
                          <Lock size={10} /> Protected
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--mastry-muted)]">
                        Your master resume (source of truth) · Parsed: {defaultResume.parsed_status}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/dashboard/resume/upload"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold hover:border-[#0056C8]"
                    >
                      <Upload size={13} /> Replace
                    </Link>
                    <Link
                      href="/dashboard/ai-agent"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#031B4E]"
                    >
                      <Bot size={13} /> Tailor with AI
                    </Link>
                  </div>
                </div>
              </Card>
            ) : (
              <EmptyState
                title="No default master resume uploaded yet"
                description="Upload your master resume (PDF or DOCX). MAstry preserves your verified facts and tailors separate job-specific versions."
                action={
                  <Link
                    href="/dashboard/resume/upload"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white"
                  >
                    <Upload size={14} /> Upload Default Resume
                  </Link>
                }
              />
            )}

            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold">Job-Specific Versions</h2>
                <Link href="/dashboard/resume/versions" className="text-xs font-bold text-[#0056C8] hover:underline">
                  All Versions ({versions.length}) →
                </Link>
              </div>

              {versions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--mastry-border)] p-6 text-center">
                  <p className="text-sm text-[var(--mastry-muted)]">
                    No job-specific versions created yet. Use Builder or AI Career Agent to generate tailored versions.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {versions.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-3.5 transition hover:border-[#0056C8] dark:bg-[#0B1730]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] text-[#0056C8]">
                          <FileText size={18} />
                        </div>
                        <div>
                          <div className="text-sm font-extrabold">{v.title}</div>
                          <div className="text-xs text-[var(--mastry-muted)]">
                            {v.company_name || "Target Job"} · Status: {v.status}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-bold text-[#138A62]">
                          {v.ats_score}% ATS
                        </span>
                        <Link
                          href="/dashboard/resume/versions"
                          className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-2.5 py-1 text-xs font-bold hover:border-[#0056C8]"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <Link
                  href="/dashboard/resume/builder"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0056C8] py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#031B4E]"
                >
                  <Plus size={14} /> Create Tailored Resume
                </Link>
                <Link
                  href="/dashboard/resume/analyzer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] py-2.5 text-xs font-extrabold hover:border-[#0056C8]"
                >
                  <Sparkles size={14} className="text-[#0056C8]" /> Run ATS Analyzer
                </Link>
              </div>
            </Card>

            {otherResumes.length > 0 && (
              <Card className="space-y-3">
                <h2 className="text-sm font-extrabold">Other Uploaded Resumes</h2>
                <div className="space-y-2.5">
                  {otherResumes.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{r.file_name}</div>
                        <div className="text-xs text-[var(--mastry-muted)]">Parsed: {r.parsed_status}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void makeDefault(r.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                      >
                        <CheckCircle2 size={13} /> Set Default
                      </button>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
