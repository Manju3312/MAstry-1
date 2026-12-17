"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Paperclip,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, MastryBotMascot, StatusBadge } from "@/components/ui/Primitives";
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
      setMsg(action === "approve" ? "Application approved and submitted!" : "Prepared application skipped.");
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
      subtitle="Default Resume → Verified Job Match → Job-Specific Tailored Resume → Human Approval."
    >
      <div className="mx-auto max-w-3xl space-y-5">
        {/* Clean Header Strip with Chat | Activity Underline Switcher matching showcase */}
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mastry-border)] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <Link
                href="/dashboard"
                className="rounded-lg p-1 text-[var(--mastry-muted)] hover:bg-[#F5F8FF] hover:text-[#0056C8]"
                aria-label="Back to dashboard"
              >
                <ArrowLeft size={16} />
              </Link>
              <h2 className="text-base font-extrabold">AI Career Agent</h2>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--mastry-muted)]">Source:</span>
              <select
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                className="rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] px-3 py-1 text-xs font-bold dark:bg-[#0B1730]"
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

          <div className="grid grid-cols-2 border-b border-[var(--mastry-border)] bg-[#F5F8FF]/60 dark:bg-[#0B1730]">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-extrabold transition ${
                tab === "chat"
                  ? "border-[#0056C8] bg-[var(--mastry-card)] text-[#0056C8]"
                  : "border-transparent text-[var(--mastry-muted)] hover:text-[#0056C8]"
              }`}
            >
              <Bot size={14} /> Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("activity")}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-extrabold transition ${
                tab === "activity"
                  ? "border-[#0056C8] bg-[var(--mastry-card)] text-[#0056C8]"
                  : "border-transparent text-[var(--mastry-muted)] hover:text-[#0056C8]"
              }`}
            >
              <Activity size={14} /> Activity ({history.length})
            </button>
          </div>
        </Card>

        {msg && (
          <div className="rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 px-4 py-2.5 text-xs font-bold text-[#138A62]">
            {msg}
          </div>
        )}

        {tab === "activity" ? (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Agent Execution History</h3>
              <Link href="/dashboard/ai-agent/activity" className="text-xs font-bold text-[#0056C8] hover:underline">
                Full activity log →
              </Link>
            </div>
            {history.length === 0 ? (
              <p className="text-sm text-[var(--mastry-muted)]">
                No agent runs yet. Send your first career goal below.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5"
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
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ) : (
          <div className="space-y-4">
            {/* Conversational Prompt Bubble matching right-aligned blue bubble + avatar */}
            {run ? (
              <div className="flex items-start justify-end gap-2.5">
                <div className="max-w-lg rounded-2xl rounded-tr-sm bg-gradient-to-r from-[#0056C8] to-[#0297ED] px-4 py-3 text-sm font-medium leading-relaxed text-white shadow-sm">
                  {run.prompt}
                </div>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#031B4E] text-xs font-extrabold text-white">
                  You
                </div>
              </div>
            ) : (
              <Card className="border-dashed bg-[var(--mastry-card)]">
                <div className="flex items-center gap-4">
                  <div className="shrink-0">
                    <MastryBotMascot size={64} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold">Ready to match &amp; tailor from your default resume</h3>
                    <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                      Active master source: <b>{defaultResumeName}</b>. Tell the agent your target role or location below — it checks verified openings, builds tailored resumes without inventing facts, and asks for your approval.
                    </p>
                  </div>
                </div>
              </Card>
            )}

            {/* Agent Plan Response Card with Bot Avatar + Checklist Steps */}
            {run && (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5">
                  <div className="hidden shrink-0 rounded-2xl bg-[#EBF2FF] p-1 sm:block">
                    <MastryBotMascot size={42} />
                  </div>
                  <Card className="flex-1 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold leading-snug text-[var(--mastry-text)]">
                        {(run.approvals || []).length > 0
                          ? `I've prepared ${run.approvals.length} verified job application${run.approvals.length > 1 ? "s" : ""} matching your profile. Here's the plan:`
                          : "Here is your agent execution trace:"}
                      </p>
                      <StatusBadge status={run.status} />
                    </div>

                    <div className="space-y-2 border-t border-[var(--mastry-border)] pt-3">
                      {(run.steps || []).map((s: any) => (
                        <div key={s.step_order} className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-start gap-2">
                            <Check size={14} className="mt-0.5 shrink-0 text-[#0056C8]" />
                            <div>
                              <span className="font-bold text-[var(--mastry-text)]">
                                {s.step_name}
                              </span>
                              {s.summary && (
                                <span className="ml-1.5 text-[var(--mastry-muted)]">— {s.summary}</span>
                              )}
                            </div>
                          </div>
                          <CheckCircle2 size={15} className="shrink-0 text-[#138A62]" />
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>

                {/* Prepared Job + Tailored Resume Cards */}
                {(run.approvals || []).length === 0 ? (
                  <Card>
                    <p className="text-sm text-[var(--mastry-muted)]">
                      No verified company jobs matched this run yet. Visit{" "}
                      <Link href="/dashboard/jobs" className="font-bold text-[#0056C8] underline">
                        Find Jobs
                      </Link>{" "}
                      to browse active openings.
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
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] text-base font-extrabold text-[#0056C8]">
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
                                  className="rounded-md bg-[#F5F8FF] px-2 py-0.5 text-[11px] font-semibold text-[#0056C8] dark:bg-[#132852]"
                                >
                                  {k}
                                </span>
                              ))}
                            </div>
                          )}

                          {ap.resume_preview && (
                            <div className="rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-3 dark:bg-[#0B1730]">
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
                                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0056C8] hover:underline"
                                >
                                  <Download size={12} /> {isExpanded ? "Hide Preview" : "Preview"}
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
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#031B4E]"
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

                    <div className="grid gap-3 sm:grid-cols-2">
                      {pendingApprovals.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => void approveAllPending()}
                          className="rounded-xl bg-[#0056C8] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#031B4E]"
                        >
                          Review &amp; Apply ({pendingApprovals.length})
                        </button>
                      ) : (
                        <Link
                          href="/dashboard/applications"
                          className="rounded-xl bg-[#0056C8] py-2.5 text-center text-xs font-extrabold text-white shadow-sm hover:bg-[#031B4E]"
                        >
                          Track Submitted Applications
                        </Link>
                      )}
                      <Link
                        href="/dashboard/jobs"
                        className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] py-2.5 text-center text-xs font-extrabold hover:border-[#0056C8]"
                      >
                        View All Jobs
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Rounded Bottom Composer matching showcase */}
            <Card className="sticky bottom-4 border-[var(--mastry-border)] p-3 shadow-[var(--mastry-shadow-md)]">
              <form onSubmit={executeAgent} className="space-y-2">
                <div className="flex items-center gap-2 rounded-full border border-[var(--mastry-border)] bg-[#F5F8FF] px-4 py-1.5 dark:bg-[#0B1730]">
                  <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask anything about your career..."
                    className="w-full bg-transparent py-1 text-sm outline-none"
                  />
                  <Link
                    href="/dashboard/resume/upload"
                    title="Upload or switch default resume"
                    className="rounded-full p-1.5 text-[var(--mastry-muted)] hover:bg-white hover:text-[#0056C8]"
                  >
                    <Paperclip size={16} />
                  </Link>
                  <button
                    type="submit"
                    disabled={busy}
                    aria-label="Send prompt to AI Career Agent"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0056C8] text-white transition hover:bg-[#031B4E] disabled:opacity-60"
                  >
                    <Send size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between px-2 text-[11px] text-[var(--mastry-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={12} className="text-[#138A62]" /> Approval-gated: never invents experience or submits unapproved.
                  </span>
                  <span>{busy ? "Running LangGraph Agent..." : `Master: ${defaultResumeName}`}</span>
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
