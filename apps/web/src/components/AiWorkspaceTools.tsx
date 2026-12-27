"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Plus,
  Rocket,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  type AgentRunItem,
  type AICoverLetterItem,
  type AILearningItem,
  type AIMemoryItem,
  type AIPracticeTestItem,
  API_V1,
  apiFetch,
  getStoredToken,
  type JobItem,
  type ResumeItem,
  type ResumeTemplateItem,
  type ResumeVersionItem,
} from "@/lib/api";

export type WorkspaceToolTab =
  | "chat"
  | "resumes"
  | "cover-letters"
  | "exams"
  | "approvals"
  | "memory"
  | "learning";

interface Props {
  activeTab: WorkspaceToolTab;
  jobs: JobItem[];
  resumes: ResumeItem[];
  agentRuns: AgentRunItem[];
  memories: AIMemoryItem[];
  learning: AILearningItem[];
  tests: AIPracticeTestItem[];
  coverLetters: AICoverLetterItem[];
  selectedJobId: string;
  onSelectJobId: (id: string) => void;
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AiWorkspaceTools({
  activeTab,
  jobs,
  resumes,
  agentRuns,
  memories,
  learning,
  tests,
  coverLetters,
  selectedJobId,
  onSelectJobId,
  onRefreshAll,
  onNotice,
  onError,
}: Props) {
  const [tailoring, setTailoring] = useState(false);
  const [autoApplying, setAutoApplying] = useState(false);
  const [tailored, setTailored] = useState<ResumeVersionItem | null>(null);
  const [templates, setTemplates] = useState<ResumeTemplateItem[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("mastry-classic");
  const [htmlPreview, setHtmlPreview] = useState<string>("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [pendingPreview, setPendingPreview] = useState<{
    approval_id: string;
    job_id: string;
    job_title: string;
    company_name: string;
    ats_score: number;
    resume_title?: string | null;
    resume_preview?: string | null;
    answers: Record<string, string>;
    payload_hash?: string | null;
    expires_at?: string | null;
  } | null>(null);

  // Cover letter state
  const [clCompany, setClCompany] = useState("");
  const [clRole, setClRole] = useState("");
  const [clNotes, setClNotes] = useState("");
  const [generatingCl, setGeneratingCl] = useState(false);

  // Practice test state
  const [testSubject, setTestSubject] = useState("SQL & DBMS");
  const [testTopic, setTestTopic] = useState("Joins, Indexes & Normalization");
  const [testDiff, setTestDiff] = useState("intermediate");
  const [generatingTest, setGeneratingTest] = useState(false);
  const [testAnswers, setTestAnswers] = useState<Record<string, Record<string, string>>>({});

  // Memory state
  const [memKey, setMemKey] = useState("");
  const [memVal, setMemVal] = useState("");
  const [memCat, setMemCat] = useState("goal");

  // Learning state
  const [learnSubj, setLearnSubj] = useState("");
  const [learnTopic, setLearnTopic] = useState("");
  const [learnMode, setLearnMode] = useState("beginner");
  const [learnPct, setLearnPct] = useState(25);

  async function downloadAuthFile(urlPath: string, fallbackName: string) {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_V1}${urlPath}`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const cd = res.headers.get("Content-Disposition") || "";
      const m = cd.match(/filename="?([^"]+)"?/i);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = m?.[1] || fallbackName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Download failed.");
    }
  }

  useEffect(() => {
    if (activeTab !== "resumes") return;
    let active = true;
    apiFetch<{ templates: ResumeTemplateItem[] }>("/resumes/templates", { skipAuth: true })
      .then((res) => {
        if (active && res.templates?.length) setTemplates(res.templates);
      })
      .catch(() => {
        // leave default template selected
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  async function loadHtmlPreview(versionId: string, tplId: string) {
    setLoadingPreview(true);
    try {
      const token = getStoredToken();
      const res = await fetch(
        `${API_V1}/resumes/versions/${versionId}/render?template=${encodeURIComponent(tplId)}`,
        {
          credentials: "include",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (!res.ok) throw new Error(`Preview failed (${res.status})`);
      setHtmlPreview(await res.text());
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not render HTML template preview.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function consolidateMemories() {
    try {
      const res = await apiFetch<{ expired: number; deduplicated: number }>("/ai/memory/consolidate", {
        method: "POST",
      });
      onNotice(`Memory cleaned: ${res.expired} expired, ${res.deduplicated} duplicate(s) merged.`);
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not consolidate memory.");
    }
  }

  async function runTailor() {
    if (!selectedJobId) return onError("Select a verified job first.");
    setTailoring(true);
    setHtmlPreview("");
    try {
      const def = resumes.find((r) => r.is_default) || resumes[0];
      const v = await apiFetch<ResumeVersionItem>("/resumes/tailor", {
        method: "POST",
        body: JSON.stringify({
          job_id: selectedJobId,
          resume_id: def?.id || null,
          template_name: selectedTemplate,
        }),
      });
      setTailored(v);
      onNotice(`Tailored resume ready (${selectedTemplate}, ATS ${v.ats_score}/100).`);
      void loadHtmlPreview(v.id, selectedTemplate);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Tailoring failed.");
    } finally {
      setTailoring(false);
    }
  }

  async function runPrepareApplication() {
    if (!selectedJobId) return onError("Select a verified job first.");
    setAutoApplying(true);
    setPendingPreview(null);
    try {
      const def = resumes.find((r) => r.is_default) || resumes[0];
      const res = await apiFetch<{
        approval_id: string;
        job_id: string;
        job_title: string;
        company_name: string;
        ats_score: number;
        resume_title?: string | null;
        resume_preview?: string | null;
        answers: Record<string, string>;
        payload_hash?: string | null;
        expires_at?: string | null;
        status: string;
      }>("/agent/auto-apply", {
        method: "POST",
        body: JSON.stringify({ job_id: selectedJobId, resume_id: def?.id || null }),
      });
      setPendingPreview(res);
      onNotice(
        `Draft ready for "${res.job_title}" (ATS ${res.ats_score}/100). Review everything below before approving submission.`
      );
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not prepare application preview.");
    } finally {
      setAutoApplying(false);
    }
  }

  async function createCoverLetter(e: React.FormEvent) {
    e.preventDefault();
    setGeneratingCl(true);
    try {
      await apiFetch("/ai/cover-letters/generate", {
        method: "POST",
        body: JSON.stringify({
          job_id: selectedJobId || null,
          company_name: clCompany.trim() || null,
          job_title: clRole.trim() || null,
          extra_notes: clNotes.trim() || null,
        }),
      });
      setClCompany("");
      setClRole("");
      setClNotes("");
      onNotice("Company-specific cover letter generated.");
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Cover letter generation failed.");
    } finally {
      setGeneratingCl(false);
    }
  }

  async function generateTest(e: React.FormEvent) {
    e.preventDefault();
    setGeneratingTest(true);
    try {
      await apiFetch("/ai/practice-tests/generate", {
        method: "POST",
        body: JSON.stringify({
          subject: testSubject,
          topic: testTopic,
          exam_pattern: "mcq",
          difficulty: testDiff,
          count: 5,
        }),
      });
      onNotice("Practice test generated from MHAstry AI Exam Prep Agent.");
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not generate practice test.");
    } finally {
      setGeneratingTest(false);
    }
  }

  async function submitTest(testId: string) {
    const ans = testAnswers[testId] || {};
    if (Object.values(ans).filter((v) => String(v || "").trim()).length === 0) {
      onError("Please answer at least one question before submitting.");
      return;
    }
    try {
      const res = await apiFetch<AIPracticeTestItem>(`/ai/practice-tests/${testId}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers: testAnswers[testId] || {} }),
      });
      onNotice(`Test evaluated! Score: ${res.score ?? 0}% (synced to Learning Progress).`);
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not submit test.");
    }
  }

  async function addMemory(e: React.FormEvent) {
    e.preventDefault();
    if (!memKey.trim() || !memVal.trim()) return;
    try {
      await apiFetch("/ai/memory", {
        method: "POST",
        body: JSON.stringify({ category: memCat, memory_key: memKey.trim(), memory_value: memVal.trim() }),
      });
      setMemKey("");
      setMemVal("");
      onNotice("Saved to your private AI memory.");
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save memory.");
    }
  }

  async function deleteMemory(id: string) {
    try {
      await apiFetch(`/ai/memory/${id}`, { method: "DELETE" });
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not delete memory.");
    }
  }

  async function saveLearning(e: React.FormEvent) {
    e.preventDefault();
    if (!learnSubj.trim() || !learnTopic.trim()) return;
    try {
      await apiFetch("/ai/learning", {
        method: "POST",
        body: JSON.stringify({
          subject: learnSubj.trim(),
          topic: learnTopic.trim(),
          mode: learnMode,
          mastery_percent: learnPct,
        }),
      });
      setLearnSubj("");
      setLearnTopic("");
      onNotice("Learning progress saved.");
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save progress.");
    }
  }

  async function decideApproval(approvalId: string, approve: boolean, payloadHash?: string | null) {
    try {
      const res = await apiFetch<{
        approval_id: string;
        application_id?: string | null;
        status: string;
      }>(`/agent/approvals/${approvalId}/${approve ? "approve" : "reject"}`, {
        method: "POST",
        ...(approve ? { body: JSON.stringify({ payload_hash: payloadHash || null }) } : {}),
      });
      if (approve) {
        if (res.application_id && res.status === "submitted") {
          onNotice(`Application submitted & confirmed (ID: ${res.application_id.slice(0, 8)}).`);
          if (pendingPreview?.approval_id === approvalId) setPendingPreview(null);
        } else {
          onError("Backend did not confirm application submission. Please refresh Approvals to verify status.");
        }
      } else {
        onNotice("Draft application rejected. Nothing was submitted.");
        if (pendingPreview?.approval_id === approvalId) setPendingPreview(null);
      }
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Action failed.");
      await onRefreshAll();
    }
  }

  if (activeTab === "resumes") {
    return (
      <div className="mx-auto max-w-4xl space-y-5 p-6">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#075BCC]" />
            <h2 className="text-lg font-extrabold text-[#061A48]">Resume Optimizer &amp; Application Prep</h2>
          </div>
          <p className="text-xs text-[#5A6B8C]">
            Select any verified job to design a company-specific ATS resume grounded strictly in your master resume. Applications are never submitted without your explicit final review and approval.
          </p>
          <select
            value={selectedJobId}
            onChange={(e) => onSelectJobId(e.target.value)}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm font-semibold text-[#061A48]"
          >
            <option value="">Choose a verified job...</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} — {j.company_name}
              </option>
            ))}
          </select>
          {templates.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#061A48]">
                Choose Resume Template ({templates.length} ATS-Safe Designs)
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {templates.map((tpl) => {
                  const active = selectedTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplate(tpl.id);
                        if (tailored) void loadHtmlPreview(tailored.id, tpl.id);
                      }}
                      className={`rounded-2xl border p-3 text-left transition ${
                        active
                          ? "border-[#075BCC] bg-[#EFF7FF] shadow-xs"
                          : "border-[#DCE6F5] bg-[#F8FAFE] hover:border-[#075BCC]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: tpl.accent }} />
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#075BCC]">
                          {tpl.ats_rating}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-[#061A48]">{tpl.name}</p>
                      <p className="text-[10px] text-[#5A6B8C] mt-0.5">{tpl.best_for}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={tailoring || !selectedJobId}
              onClick={() => void runTailor()}
              className="rounded-xl bg-[#061A48] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#075BCC] disabled:opacity-50"
            >
              {tailoring ? "Designing..." : "Design Best-ATS Resume"}
            </button>
            <button
              type="button"
              disabled={autoApplying || !selectedJobId}
              onClick={() => void runPrepareApplication()}
              className="mastry-ribbon-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Rocket className="h-3.5 w-3.5" />
              {autoApplying ? "Preparing Preview..." : "Prepare & Preview Application"}
            </button>
          </div>
          {pendingPreview && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                    Review Required — Not Yet Submitted
                  </p>
                  <p className="text-sm font-bold text-[#061A48]">
                    {pendingPreview.job_title} — {pendingPreview.company_name}
                  </p>
                </div>
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
                  ATS {pendingPreview.ats_score}/100
                </span>
              </div>
              {pendingPreview.resume_preview && (
                <div>
                  <p className="text-[11px] font-bold text-[#061A48] mb-1">
                    Tailored Resume ({pendingPreview.resume_title || "Draft"})
                  </p>
                  <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-amber-200 bg-white p-3 font-sans text-xs text-[#2C3B59]">
                    {pendingPreview.resume_preview}
                  </pre>
                </div>
              )}
              {pendingPreview.answers && Object.keys(pendingPreview.answers).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#061A48]">Prepared Answers to Share</p>
                  {Object.entries(pendingPreview.answers).map(([q, a]) => (
                    <div key={q} className="rounded-lg border border-amber-200 bg-white p-2 text-xs">
                      <p className="font-semibold text-[#061A48]">{q}</p>
                      <p className="text-[#495A7A] mt-0.5">{a}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6B8C]">
                <span>
                  {pendingPreview.payload_hash ? `Integrity hash: ${pendingPreview.payload_hash.slice(0, 12)}…` : ""}
                  {pendingPreview.expires_at ? ` · Expires ${new Date(pendingPreview.expires_at).toLocaleString()}` : ""}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void decideApproval(pendingPreview.approval_id, true, pendingPreview.payload_hash)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Submit
                  </button>
                  <button
                    type="button"
                    onClick={() => void decideApproval(pendingPreview.approval_id, false)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            </div>
          )}
          {tailored && (
            <div className="rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#061A48]">{tailored.title}</p>
                  <p className="text-[11px] text-[#5A6B8C]">
                    Formatted document template ready — download as PDF or Microsoft Word (.docx)
                  </p>
                </div>
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
                  ATS {tailored.ats_score}/100
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthFile(
                      `/resumes/versions/${tailored.id}/download?format=pdf&template=${encodeURIComponent(selectedTemplate)}`,
                      `MHAstry-Resume-${selectedTemplate}.pdf`
                    )
                  }
                  className="mastry-ribbon-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
                >
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthFile(
                      `/resumes/versions/${tailored.id}/download?format=docx&template=${encodeURIComponent(selectedTemplate)}`,
                      `MHAstry-Resume-${selectedTemplate}.docx`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#061A48] px-4 py-2 text-xs font-bold text-white hover:bg-[#075BCC]"
                >
                  <Download className="h-3.5 w-3.5" /> Download Word (.docx)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthFile(
                      `/resumes/versions/${tailored.id}/download?format=html&template=${encodeURIComponent(selectedTemplate)}`,
                      `MHAstry-Resume-${selectedTemplate}.html`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#075BCC]/30 bg-white px-3 py-2 text-xs font-bold text-[#075BCC] hover:bg-[#EFF7FF]"
                >
                  <Download className="h-3.5 w-3.5" /> Printable HTML
                </button>
              </div>
              {loadingPreview && (
                <div className="h-[520px] animate-pulse rounded-xl border border-[#DCE6F5] bg-white p-6 flex items-center justify-center text-xs text-[#5A6B8C]">
                  Rendering formatted resume template...
                </div>
              )}
              {!loadingPreview && htmlPreview && (
                <iframe
                  title="Resume Template Preview"
                  sandbox=""
                  srcDoc={htmlPreview}
                  className="h-[640px] w-full rounded-xl border border-[#DCE6F5] bg-white shadow-sm"
                />
              )}
              {!loadingPreview && !htmlPreview && (
                <p className="text-xs text-[#5A6B8C]">
                  Click a template card above to render your formatted resume preview.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === "cover-letters") {
    return (
      <div className="mx-auto max-w-4xl space-y-5 p-6">
        <form onSubmit={createCoverLetter} className="rounded-3xl border border-[#DCE6F5] bg-white p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#061A48]">AI Cover Letter Generator</h2>
          <select
            value={selectedJobId}
            onChange={(e) => onSelectJobId(e.target.value)}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold text-[#061A48]"
          >
            <option value="">Optional: pick a verified MHAstry job...</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} — {j.company_name}
              </option>
            ))}
          </select>
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={clCompany} onChange={(e) => setClCompany(e.target.value)} placeholder="Company (if not selecting job)" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
            <input value={clRole} onChange={(e) => setClRole(e.target.value)} placeholder="Target Role" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
          </div>
          <textarea rows={2} value={clNotes} onChange={(e) => setClNotes(e.target.value)} placeholder="Optional highlights or JD excerpt" className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3 text-xs" />
          <button type="submit" disabled={generatingCl} className="mastry-ribbon-gradient rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            {generatingCl ? "Generating..." : "Generate Cover Letter"}
          </button>
        </form>
        <div className="space-y-3">
          {coverLetters.map((cl) => (
            <div key={cl.id} className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#061A48]">{cl.job_title} — {cl.company_name}</p>
                <button
                  type="button"
                  onClick={() => void downloadAuthFile(`/ai/cover-letters/${cl.id}/download`, "cover-letter.md")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6F5] px-2.5 py-1 text-xs font-bold text-[#075BCC]"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
              <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#F8FAFE] p-3 font-sans text-xs text-[#2C3B59]">
                {cl.content_markdown}
              </pre>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeTab === "exams") {
    return (
      <div className="mx-auto max-w-4xl space-y-5 p-6">
        <form onSubmit={generateTest} className="rounded-3xl border border-[#DCE6F5] bg-white p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[#075BCC]" />
            <h2 className="text-lg font-extrabold text-[#061A48]">Exam Prep &amp; Practice Tests</h2>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <input required value={testSubject} onChange={(e) => setTestSubject(e.target.value)} placeholder="Subject" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
            <input required value={testTopic} onChange={(e) => setTestTopic(e.target.value)} placeholder="Topic" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
            <select value={testDiff} onChange={(e) => setTestDiff(e.target.value)} className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold">
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <button type="submit" disabled={generatingTest} className="mastry-ribbon-gradient rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            {generatingTest ? "Generating Test..." : "Generate 5-Question Practice Test"}
          </button>
        </form>
        {tests.map((t) => (
          <div key={t.id} className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#061A48]">{t.subject} — {t.topic}</p>
              <span className="rounded-lg bg-[#EFF7FF] px-2.5 py-1 font-mono font-bold text-[#075BCC]">
                {t.status === "evaluated" ? `Score: ${t.score ?? 0}%` : t.difficulty}
              </span>
            </div>
            {t.questions.map((q, idx) => {
              const qid = q.id || `q${idx + 1}`;
              const evalItem = t.evaluation?.items?.find((it) => it.id === qid);
              return (
                <div key={qid} className="rounded-xl bg-[#F8FAFE] p-3 space-y-1.5">
                  <p className="font-bold text-[#061A48]">{idx + 1}. {q.question}</p>
                  {q.options && q.options.length > 0 ? (
                    <div className="grid gap-1 sm:grid-cols-2">
                      {q.options.map((opt) => (
                        <label key={opt} className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5">
                          <input
                            type="radio"
                            name={`${t.id}-${qid}`}
                            disabled={t.status === "evaluated"}
                            checked={(t.status === "evaluated" ? t.answers?.[qid] : testAnswers[t.id]?.[qid]) === opt}
                            onChange={() =>
                              setTestAnswers((prev) => ({
                                ...prev,
                                [t.id]: { ...(prev[t.id] || {}), [qid]: opt },
                              }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <input
                      disabled={t.status === "evaluated"}
                      value={(t.status === "evaluated" ? t.answers?.[qid] : testAnswers[t.id]?.[qid]) || ""}
                      onChange={(e) =>
                        setTestAnswers((prev) => ({
                          ...prev,
                          [t.id]: { ...(prev[t.id] || {}), [qid]: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-[#DCE6F5] bg-white px-2.5 py-1.5"
                    />
                  )}
                  {evalItem && (
                    <p className={`text-[11px] font-semibold ${evalItem.is_correct ? "text-emerald-700" : "text-red-600"}`}>
                      {evalItem.is_correct ? "Correct!" : `Answer: ${evalItem.correct_answer}`} — {evalItem.explanation}
                    </p>
                  )}
                </div>
              );
            })}
            {t.status !== "evaluated" && (
              <button type="button" onClick={() => void submitTest(t.id)} className="rounded-xl bg-[#061A48] px-4 py-2 font-bold text-white">
                Submit &amp; Grade
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (activeTab === "approvals") {
    const items = agentRuns.flatMap((r) => r.approvals || []);
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <h2 className="text-lg font-extrabold text-[#061A48]">Application Approval Center</h2>
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C7D7EE] bg-white p-8 text-center text-xs text-[#5A6B8C]">
            No pending AI application approvals. Every submission always requires your individual confirmation.
          </div>
        ) : (
          items.map((ap) => (
            <div key={ap.approval_id} className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#061A48]">{ap.job_title} — {ap.company_name}</p>
                  <p className="text-xs text-[#5A6B8C]">
                    ATS {ap.ats_score}/100 · Status:{" "}
                    <span className="font-semibold capitalize">{ap.status}</span>
                    {ap.application_id ? ` · Confirmed ID: ${ap.application_id.slice(0, 8)}` : ""}
                  </p>
                  {(ap.payload_hash || ap.expires_at) && (
                    <p className="mt-0.5 text-[11px] font-mono text-[#5A6B8C]">
                      {ap.payload_hash ? `hash:${ap.payload_hash.slice(0, 12)}` : ""}
                      {ap.expires_at ? ` · expires ${new Date(ap.expires_at).toLocaleString()}` : ""}
                    </p>
                  )}
                  {ap.invalidated_reason && (
                    <p className="mt-1 text-xs font-semibold text-amber-700">{ap.invalidated_reason}</p>
                  )}
                </div>
                {ap.status === "pending" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decideApproval(ap.approval_id, true, ap.payload_hash)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Submit
                    </button>
                    <button
                      type="button"
                      onClick={() => void decideApproval(ap.approval_id, false)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
              {ap.status === "pending" && ap.resume_preview && (
                <details className="rounded-xl bg-[#F8FAFE] p-3 text-xs">
                  <summary className="cursor-pointer font-bold text-[#075BCC]">
                    Preview tailored resume &amp; prepared answers
                  </summary>
                  <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white p-2.5 font-sans text-[#2C3B59]">
                    {ap.resume_preview}
                  </pre>
                  {ap.prepared_answers && Object.keys(ap.prepared_answers).length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {Object.entries(ap.prepared_answers).map(([q, a]) => (
                        <div key={q} className="rounded-lg bg-white p-2">
                          <p className="font-semibold text-[#061A48]">{q}</p>
                          <p className="text-[#495A7A]">{a}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  if (activeTab === "memory") {
    return (
      <div className="mx-auto max-w-4xl space-y-5 p-6">
        <form onSubmit={addMemory} className="rounded-3xl border border-[#DCE6F5] bg-white p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Brain className="h-5 w-5 text-[#075BCC]" />
            <h2 className="text-lg font-extrabold text-[#061A48]">Personal AI Memory</h2>
          </div>
          <p className="text-xs text-[#5A6B8C]">
            Private and isolated to your account. Edit or delete any preference MHAstry AI should remember.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <select value={memCat} onChange={(e) => setMemCat(e.target.value)} className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold">
              <option value="goal">Career Goal</option>
              <option value="preference">Job Preference</option>
              <option value="learning">Learning Goal</option>
              <option value="skill">Skill Note</option>
            </select>
            <input required value={memKey} onChange={(e) => setMemKey(e.target.value)} placeholder="Key (e.g. Target Role)" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
            <input required value={memVal} onChange={(e) => setMemVal(e.target.value)} placeholder="Value (e.g. Backend AI Engineer)" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="mastry-ribbon-gradient inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold text-white">
              <Plus className="h-3.5 w-3.5" /> Save Memory
            </button>
            <button
              type="button"
              onClick={() => void consolidateMemories()}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2 text-xs font-bold text-[#075BCC] hover:bg-[#EFF7FF]"
            >
              Consolidate &amp; Expire Stale
            </button>
          </div>
        </form>
        <div className="space-y-2">
          {memories.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE6F5] bg-white px-4 py-3 text-xs">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#EFF7FF] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#075BCC]">{m.category}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {m.provenance}
                  </span>
                  {typeof m.confidence === "number" && (
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-700">
                      {Math.round(m.confidence * 100)}%
                    </span>
                  )}
                  {m.expires_at && (
                    <span className="text-[10px] text-[#5A6B8C]">
                      Expires {new Date(m.expires_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <div>
                  <strong className="text-[#061A48]">{m.memory_key}:</strong>{" "}
                  <span className="text-[#2C3B59]">{m.memory_value}</span>
                </div>
              </div>
              <button type="button" onClick={() => void deleteMemory(m.id)} className="text-[#5A6B8C] hover:text-red-600">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <form onSubmit={saveLearning} className="rounded-3xl border border-[#DCE6F5] bg-white p-6 space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#075BCC]" />
          <h2 className="text-lg font-extrabold text-[#061A48]">Learning Progress Tracker</h2>
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <input required value={learnSubj} onChange={(e) => setLearnSubj(e.target.value)} placeholder="Subject (e.g. DSA)" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
          <input required value={learnTopic} onChange={(e) => setLearnTopic(e.target.value)} placeholder="Topic (e.g. Graphs)" className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
          <select value={learnMode} onChange={(e) => setLearnMode(e.target.value)} className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold">
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
            <option value="exam">Exam Prep</option>
            <option value="interview">Interview</option>
            <option value="project">Project</option>
          </select>
          <input type="number" min={0} max={100} value={learnPct} onChange={(e) => setLearnPct(Number(e.target.value))} className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs" />
        </div>
        <button type="submit" className="mastry-ribbon-gradient rounded-xl px-4 py-2 text-xs font-bold text-white">
          Save Progress
        </button>
      </form>
      <div className="space-y-2.5">
        {learning.map((l) => (
          <div key={l.id} className="rounded-2xl border border-[#DCE6F5] bg-white p-4 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-bold text-[#061A48]">{l.subject} — {l.topic}</p>
              <span className="font-mono font-bold text-[#075BCC]">{l.mastery_percent}% · {l.mode}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#EFF7FF]">
              <div className="mastry-ribbon-gradient h-2 rounded-full" style={{ width: `${Math.min(100, Math.max(0, l.mastery_percent))}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
