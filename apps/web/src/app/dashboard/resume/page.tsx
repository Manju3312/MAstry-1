"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bot, CheckCircle2, FileText, Lock, Plus, Sparkles, Upload } from "lucide-react";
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
      // handled gracefully
    }
  }

  const defaultResume = resumes.find((r) => r.is_default) || resumes[0];
  const otherResumes = resumes.filter((r) => r.id !== defaultResume?.id);

  return (
    <WorkspaceShell
      area="student"
      title="Resume Center"
      subtitle="Preserve your default master resume and generate ATS-scored, job-specific tailored versions."
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Segmented Sub-Nav Tabs matching showcase */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-1 shadow-[var(--mastry-shadow-sm)]">
            <Link
              href="/dashboard/resume"
              className="rounded-xl bg-[#0056C8] px-4 py-1.5 text-xs font-bold text-white shadow-sm"
            >
              My Resumes
            </Link>
            <Link
              href="/dashboard/resume/builder"
              className="rounded-xl px-4 py-1.5 text-xs font-bold text-[var(--mastry-muted)] hover:text-[#0056C8]"
            >
              Builder
            </Link>
            <Link
              href="/dashboard/resume/analyzer"
              className="rounded-xl px-4 py-1.5 text-xs font-bold text-[var(--mastry-muted)] hover:text-[#0056C8]"
            >
              Analyzer (ATS)
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/resume/upload"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold hover:border-[#0056C8]"
            >
              <Upload size={14} /> Upload Resume
            </Link>
            <Link
              href="/dashboard/resume/builder"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#031B4E]"
            >
              <Plus size={14} /> Create Tailored Resume
            </Link>
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Loading resumes & versions..." />
        ) : (
          <div className="space-y-6">
            {/* Protected Default Master Resume Card */}
            {defaultResume ? (
              <Card className="border-[#138A62]/25 bg-gradient-to-r from-[#EFF8FF]/70 to-[var(--mastry-card)]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0056C8] text-white shadow-sm">
                      <FileText size={22} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold">{defaultResume.file_name}</h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62]">
                          <Lock size={11} /> Protected
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--mastry-muted)]">
                        Your master resume (source of truth) · Parsed status: {defaultResume.parsed_status}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/dashboard/resume/analyzer"
                      className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold hover:border-[#0056C8]"
                    >
                      Run ATS Check
                    </Link>
                    <Link
                      href="/dashboard/ai-agent"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#031B4E]"
                    >
                      <Bot size={14} /> Tailor with AI
                    </Link>
                  </div>
                </div>
              </Card>
            ) : (
              <EmptyState
                title="No master resume uploaded yet"
                description="Upload your default resume (PDF or DOCX). MAstry protects your source facts and uses it to tailor job-specific versions."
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

            {/* Job-Specific Tailored Versions */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold">Job-Specific Versions</h2>
                  <p className="text-xs text-[var(--mastry-muted)]">
                    Tailored copies linked to individual company jobs without altering your default resume.
                  </p>
                </div>
                <Link href="/dashboard/resume/versions" className="text-xs font-bold text-[#0056C8] hover:underline">
                  All Versions ({versions.length}) →
                </Link>
              </div>

              {versions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--mastry-border)] p-6 text-center">
                  <p className="text-sm text-[var(--mastry-muted)]">
                    No job-specific versions yet. Generate one using the Builder or ask the AI Career Agent.
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Link
                      href="/dashboard/resume/builder"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white"
                    >
                      <Sparkles size={14} /> + Create Tailored Resume
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {versions.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5 transition hover:border-[#0056C8]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0056C8]">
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
                          className="rounded-lg border border-[var(--mastry-border)] px-2.5 py-1 text-xs font-bold hover:border-[#0056C8]"
                        >
                          Inspect
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <Link
                href="/dashboard/resume/builder"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0056C8] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#031B4E]"
              >
                <Plus size={14} /> Create Tailored Resume
              </Link>
            </Card>

            {/* Other Uploaded Resumes */}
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
