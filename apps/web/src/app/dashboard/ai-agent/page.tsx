"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Bot, Check, Send, ShieldCheck, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function AiAgentPage() {
  const [prompt, setPrompt] = useState("Find five AI Engineer internships in Hyderabad, check my eligibility, tailor my default resume and prepare applications.");
  const [resumes, setResumes] = useState<any[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [targetJobId, setTargetJobId] = useState<string | null>(null);
  const [run, setRun] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const jid = sp.get("jobId");
    if (jid) {
      setTargetJobId(jid);
      setPrompt("Check my eligibility for this company job, tailor my default resume as per the job description, and prepare my application.");
    }
    apiFetch<any[]>("/api/v1/resumes")
      .then((rows) => {
        setResumes(rows);
        const def = rows.find((r) => r.is_default) || rows[0];
        if (def) setResumeId(def.id);
      })
      .catch((err: unknown) => setMsg(err instanceof Error ? err.message : "Unable to load resumes."));
    apiFetch<any[]>("/api/v1/agent/runs")
      .then((runs) => {
        if (!jid && runs[0]) setRun(runs[0]);
      })
      .catch(() => undefined);
  }, []);

  async function executeAgent(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const created = await apiFetch("/api/v1/agent/runs", {
        method: "POST",
        body: JSON.stringify({ prompt, resume_id: resumeId || undefined, target_job_id: targetJobId || undefined }),
      });
      setRun(created);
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
      setMsg(action === "approve" ? "Application approved and submitted!" : "Prepared application rejected.");
    } catch (err: any) {
      setMsg(err.message);
    }
  }

  return (
    <WorkspaceShell area="student" title="MAstry AI Career Agent" subtitle="LangGraph workflow: Default Resume → Job Match → Tailored Resume → Explicit Human Approval.">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--mastry-muted)]">
          Default Resume: <b>{(resumes.find((r) => r.id === resumeId) || resumes[0])?.file_name || "Profile Baseline"}</b>
        </div>
        <Link href="/dashboard/ai-agent/activity" className="text-xs font-bold text-[#075BCC]">View All Agent Runs →</Link>
      </div>

      <Card className="mb-6">
        <form onSubmit={executeAgent} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold">Default Resume Source:</label>
            <select value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs">
              {resumes.map((r) => <option key={r.id} value={r.id}>{r.file_name}{r.is_default ? " (Default)" : ""}</option>)}
            </select>
          </div>
          <textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} className="w-full rounded-xl border border-[var(--mastry-border)] p-3 text-sm" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--mastry-muted)]">
              <ShieldCheck size={14} className="text-[#138A62]" /> Agent never submits without your approval.
            </span>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#071B4B]">
              <Send size={15} /> {busy ? "Running LangGraph Agent..." : "Run AI Career Agent"}
            </button>
          </div>
        </form>
        {msg && <p className="mt-3 text-xs font-semibold text-[#075BCC]">{msg}</p>}
      </Card>

      {run && (
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-bold"><Bot size={18} className="text-[#075BCC]" /> Execution Progress</h2>
              <StatusBadge status={run.status} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {(run.steps || []).map((s: any) => (
                <div key={s.step_order} className="rounded-xl border border-[var(--mastry-border)] p-3">
                  <div className="text-xs font-bold text-[#075BCC]">Step {s.step_order}: {s.step_name}</div>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">{s.summary}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="space-y-4">
            <h2 className="text-lg font-extrabold">Prepared Tailored Resumes &amp; Approvals ({run.approvals?.length || 0})</h2>
            {(run.approvals || []).length === 0 && (
              <Card>
                <p className="text-sm text-[var(--mastry-muted)]">
                  No verified company jobs matched this run yet. Browse{" "}
                  <Link href="/dashboard/jobs" className="font-semibold text-[#075BCC] underline">Verified Jobs</Link>{" "}
                  or adjust your query once employers publish openings.
                </p>
              </Card>
            )}
            {(run.approvals || []).map((ap: any) => (
              <Card key={ap.approval_id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold">{ap.job_title} — {ap.company_name}</h3>
                    <p className="text-xs text-[var(--mastry-muted)]">ATS Score: {ap.ats_score}/100 · Tailored from default resume</p>
                  </div>
                  <StatusBadge status={ap.status} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(ap.matched_keywords || []).map((k: string) => <span key={k} className="rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-semibold text-[#138A62]">{k}</span>)}
                </div>
                {ap.resume_preview && (
                  <pre className="max-h-60 overflow-auto rounded-xl bg-[var(--mastry-bg)] p-3 text-xs whitespace-pre-wrap">{ap.resume_preview}</pre>
                )}
                {ap.status === "pending" && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void decide(ap.approval_id, "approve")} className="inline-flex items-center gap-1.5 rounded-xl bg-[#138A62] px-4 py-2 text-xs font-bold text-white">
                      <Check size={14} /> Approve &amp; Submit Application
                    </button>
                    <button type="button" onClick={() => void decide(ap.approval_id, "reject")} className="inline-flex items-center gap-1.5 rounded-xl border border-[#D34E5B] px-4 py-2 text-xs font-bold text-[#D34E5B]">
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
