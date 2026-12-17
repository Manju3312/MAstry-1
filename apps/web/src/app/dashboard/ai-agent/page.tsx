"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  FileText,
  Paperclip,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function AiAgentPage() {
  const [tab, setTab] = useState<"chat" | "activity">("chat");
  const [prompt, setPrompt] = useState(
    "Find five AI Engineer internships in Hyderabad, check my eligibility, tailor my default resume and prepare applications."
  );
  const [resumes, setResumes] = useState<any[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [targetJobId, setTargetJobId] = useState<string | null>(null);
  const [run, setRun] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [expandedPreview, setExpandedPreview] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function refreshRuns(selectLatestIfEmpty = false) {
    try {
      const runs = await apiFetch<any[]>("/api/v1/agent/runs");
      setHistory(runs);
      if (selectLatestIfEmpty && runs[0]) {
        const detail = await apiFetch(`/api/v1/agent/runs/${runs[0].id}`).catch(() => runs[0]);
        setRun(detail);
      }
    } catch {
      // silent fallback
    }
  }

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const jid = sp.get("jobId");
    if (jid) {
      setTargetJobId(jid);
      setPrompt(
        "Check my eligibility for this company job, tailor my default resume as per the job description, and prepare my application."
      );
    }
    apiFetch<any[]>("/api/v1/resumes")
      .then((rows) => {
        setResumes(rows);
        const def = rows.find((r) => r.is_default) || rows[0];
        if (def) setResumeId(def.id);
      })
      .catch((err: unknown) => setMsg(err instanceof Error ? err.message : "Unable to load resumes."));
    void refreshRuns(!jid);
  }, []);

  async function executeAgent(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setBusy(true);
    setMsg("");
    setTab("chat");
    try {
      const created = await apiFetch<any>("/api/v1/agent/runs", {
        method: "POST",
        body: JSON.stringify({
          prompt: prompt.trim(),
          resume_id: resumeId || undefined,
          target_job_id: targetJobId || undefined,
        }),
      });
      setRun(created);
      await refreshRuns(false);
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function decide(approvalId: string, action: "approve" | "reject") {
    try {
      await apiFetch(`/api/v1/agent/approvals/${approvalId}/${action}`, {
        method: "POST",
        headers: action === "approve" ? { "Idempotency-Key": crypto.randomUUID() } : {},
      });
      if (run) {
        const refreshed = await apiFetch(`/api/v1/agent/runs/${run.id}`);
        setRun(refreshed);
      }
      await refreshRuns(false);
      setMsg(action === "approve" ? "Application approved and submitted!" : "Prepared application rejected.");
    } catch (err: any) {
      setMsg(err.message);
    }
  }

  async function approveAllPending() {
    const pending = (run?.approvals || []).filter((a: any) => a.status === "pending");
    for (const ap of pending) {
      await decide(ap.approval_id, "approve");
    }
  }

  const pendingApprovals = (run?.approvals || []).filter((a: any) => a.status === "pending");
  const defaultResumeName =
    (resumes.find((r) => r.id === resumeId) || resumes[0])?.file_name || "Profile Baseline";

  return (
    <WorkspaceShell
      area="student"
      title="AI Career Agent"
      subtitle="Default Resume → Verified Job Match → Job-Specific Tailored Resume → Explicit Human Approval."
    >
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Top Segmented Tabs: Chat | Activity */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-1 shadow-[var(--mastry-shadow-sm)]">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                tab === "chat" ? "bg-[#0056C8] text-white shadow-sm" : "text-[var(--mastry-muted)]"
              }`}
            >
              <Bot size={14} /> Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("activity")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                tab === "activity" ? "bg-[#0056C8] text-white shadow-sm" : "text-[var(--mastry-muted)]"
              }`}
            >
              <Activity size={14} /> Activity ({history.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--mastry-muted)]">Source Resume:</span>
            <select
              value={resumeId}
              onChange={(e) => setResumeId(e.target.value)}
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-1.5 text-xs font-semibold"
            >
              {resumes.length === 0 ? (
                <option value="">Profile Baseline</option>
              ) : (
                resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.file_name}
                    {r.is_default ? " (Default)" : ""}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {msg && (
          <div className="rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 px-4 py-2.5 text-xs font-semibold text-[#138A62]">
            {msg}
          </div>
        )}

        {tab === "activity" ? (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">Agent Execution History</h2>
              <Link href="/dashboard/ai-agent/activity" className="text-xs font-bold text-[#0056C8] hover:underline">
                Full activity log →
              </Link>
            </div>
            {history.length === 0 ? (
              <p className="text-sm text-[var(--mastry-muted)]">
                No agent runs recorded yet. Ask the AI Career Agent below to discover matching roles and tailor your resume.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{item.prompt}</p>
                      <p className="mt-0.5 text-xs text-[var(--mastry-muted)]">
                        {item.created_at ? new Date(item.created_at).toLocaleString() : "Recent run"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={item.status} />
                      <button
                        type="button"
                        onClick={async () => {
                          const detail = await apiFetch(`/api/v1/agent/runs/${item.id}`).catch(() => item);
                          setRun(detail);
                          setTab("chat");
                        }}
                        className="rounded-lg border border-[var(--mastry-border)] px-3 py-1 text-xs font-bold hover:border-[#0056C8]"
                      >
                        Inspect
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ) : (
          <div className="space-y-5">
            {/* Conversational Prompt Bubble */}
            {run ? (
              <div className="flex justify-end">
                <div className="max-w-xl rounded-2xl rounded-br-sm bg-gradient-to-r from-[#0056C8] to-[#0297ED] px-4 py-3 text-sm font-medium text-white shadow-sm">
                  {run.prompt}
                </div>
              </div>
            ) : (
              <Card className="border-dashed bg-[var(--mastry-card)]">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0056C8]">
                    <Bot size={20} />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold">Ready to analyze your profile &amp; default resume</h2>
                    <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                      Using <b>{defaultResumeName}</b>, the LangGraph agent checks your eligibility against verified openings, tailors job-specific resumes without inventing facts, and asks for your explicit approval before submitting.
                    </p>
                  </div>
                </div>
              </Card>
            )}

            {/* Agent Response Card with Checklist Plan + Matched Approvals */}
            {run && (
              <div className="space-y-4">
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0056C8]">
                        <Bot size={18} />
                      </div>
                      <div>
                        <div className="text-sm font-extrabold">
                          {(run.approvals || []).length > 0
                            ? `Prepared ${run.approvals.length} tailored application${run.approvals.length > 1 ? "s" : ""} matching your profile:`
                            : "Agent Execution Plan"}
                        </div>
                        <div className="text-xs text-[var(--mastry-muted)]">
                          Run ID: <span className="font-mono">{String(run.id).slice(0, 8)}</span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={run.status} />
                  </div>

                  {/* Step-by-step checklist like the showcase */}
                  <div className="space-y-2 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)]/55 p-3.5">
                    {(run.steps || []).map((s: any) => (
                      <div key={s.step_order} className="flex items-start justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2">
                          <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#138A62]" />
                          <div>
                            <span className="font-bold text-[var(--mastry-text)]">
                              Step {s.step_order}: {s.step_name}
                            </span>
                            {s.summary && <p className="text-[var(--mastry-muted)]">{s.summary}</p>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Prepared Tailored Resume & Approval Cards */}
                {(run.approvals || []).length === 0 ? (
                  <Card>
                    <p className="text-sm text-[var(--mastry-muted)]">
                      No verified company jobs matched this query yet. Browse{" "}
                      <Link href="/dashboard/jobs" className="font-bold text-[#0056C8] underline">
                        Find Jobs
                      </Link>{" "}
                      or select a specific job to tailor directly.
                    </p>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {(run.approvals || []).map((ap: any) => {
                      const isExpanded = Boolean(expandedPreview[ap.approval_id]);
                      const initial = (ap.company_name || "M")[0].toUpperCase();
                      return (
                        <Card key={ap.approval_id} className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF8FF] text-base font-extrabold text-[#0056C8]">
                                {initial}
                              </div>
                              <div>
                                <h3 className="text-sm font-extrabold">{ap.job_title}</h3>
                                <p className="text-xs text-[var(--mastry-muted)]">{ap.company_name}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-bold text-[#138A62]">
                                {ap.ats_score}% Match
                              </span>
                              <StatusBadge status={ap.status} />
                            </div>
                          </div>

                          {(ap.matched_keywords || []).length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {ap.matched_keywords.map((k: string) => (
                                <span
                                  key={k}
                                  className="rounded-md bg-[#EFF8FF] px-2 py-0.5 text-[11px] font-semibold text-[#0056C8]"
                                >
                                  {k}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Tailored Resume File Chip */}
                          {ap.resume_preview && (
                            <div className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)]/70 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2 text-xs font-bold">
                                  <FileText size={14} className="text-[#D34E5B]" />
                                  Tailored_Resume_{(ap.company_name || "Role").replace(/\s+/g, "_")}.md
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedPreview((prev) => ({
                                      ...prev,
                                      [ap.approval_id]: !prev[ap.approval_id],
                                    }))
                                  }
                                  className="text-xs font-bold text-[#0056C8] hover:underline"
                                >
                                  {isExpanded ? "Hide Preview" : "Preview Tailored Resume"}
                                </button>
                              </div>
                              {isExpanded && (
                                <pre className="mt-3 max-h-60 overflow-auto rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3 text-xs whitespace-pre-wrap">
                                  {ap.resume_preview}
                                </pre>
                              )}
                            </div>
                          )}

                          {ap.status === "pending" && (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void decide(ap.approval_id, "approve")}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white hover:bg-[#031B4E]"
                              >
                                <Check size={14} /> Review &amp; Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => void decide(ap.approval_id, "reject")}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D34E5B]/40 px-4 py-2 text-xs font-bold text-[#D34E5B] hover:bg-[#D34E5B]/10"
                              >
                                <X size={14} /> Skip
                              </button>
                            </div>
                          )}
                        </Card>
                      );
                    })}

                    {pendingApprovals.length > 1 && (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => void approveAllPending()}
                          className="flex-1 rounded-xl bg-[#0056C8] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#031B4E]"
                        >
                          Review &amp; Apply All ({pendingApprovals.length})
                        </button>
                        <Link
                          href="/dashboard/jobs"
                          className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-5 py-2.5 text-xs font-bold hover:border-[#0056C8]"
                        >
                          View All Jobs
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Bottom Interactive Composer Bar */}
            <Card className="sticky bottom-4 border-[#0056C8]/25 shadow-[var(--mastry-shadow-md)]">
              <form onSubmit={executeAgent} className="space-y-2.5">
                <div className="flex items-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2">
                  <Sparkles size={16} className="shrink-0 text-[#0056C8]" />
                  <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask anything about your career, target jobs, or resume tailoring..."
                    className="w-full bg-transparent text-sm outline-none"
                  />
                  <Link
                    href="/dashboard/resume/upload"
                    title="Upload or change default resume"
                    className="rounded-lg p-1.5 text-[var(--mastry-muted)] hover:bg-[var(--mastry-card)] hover:text-[#0056C8]"
                  >
                    <Paperclip size={16} />
                  </Link>
                  <button
                    type="submit"
                    disabled={busy}
                    aria-label="Run AI Career Agent"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0056C8] text-white transition hover:bg-[#031B4E] disabled:opacity-60"
                  >
                    <Send size={15} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mastry-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={13} className="text-[#138A62]" />
                    Source-truth verified: never invents experience or submits without approval.
                  </span>
                  <span>{busy ? "Running LangGraph Agent..." : `Default: ${defaultResumeName}`}</span>
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
