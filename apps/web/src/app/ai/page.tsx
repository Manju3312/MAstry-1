"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Download,
  FileText,
  History,
  Paperclip,
  Plus,
  Rocket,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  Wrench,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import {
  type AgentRunItem,
  type AIConversationItem,
  type AIMessageItem,
  API_V1,
  apiFetch,
  getStoredToken,
  isRecruiterAccount,
  type JobItem,
  type ResumeItem,
  type ResumeVersionItem,
  streamUnifiedAiChat,
} from "@/lib/api";

const STUDENT_PROMPTS = [
  "Audit my default resume and tell me the top 5 ways to improve it",
  "Check my resume ATS score against open verified jobs",
  "Run a 3-question technical interview coaching session for a software role",
  "Build a 4-week skill roadmap based on my profile and target roles",
  "Check my application statuses and recommend next actions",
];

const RECRUITER_PROMPTS = [
  "Draft a clear, inclusive Job Description for a Full-Stack Engineer",
  "Summarize our organization's current hiring pipeline and stage counts",
  "Review our recent applicants and suggest structured interview questions",
  "Create a 3-round interview scorecard and rubric for early-career hires",
];

function UnifiedAiInner() {
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const prefillPrompt = searchParams.get("prompt") || "";
  const prefillJobId = searchParams.get("jobId") || "";

  const isRecruiter = isRecruiterAccount(user);
  const quickPrompts = isRecruiter ? RECRUITER_PROMPTS : STUDENT_PROMPTS;

  const [conversations, setConversations] = useState<AIConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessageItem[]>([]);
  const [input, setInput] = useState(prefillPrompt);
  const [streamingText, setStreamingText] = useState("");
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Student inline resume designer & auto-apply (all inside ONE unified AI)
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(prefillJobId);
  const [tailoredPreview, setTailoredPreview] = useState<ResumeVersionItem | null>(null);
  const [tailoring, setTailoring] = useState(false);
  const [autoApplying, setAutoApplying] = useState(false);
  const [agentRuns, setAgentRuns] = useState<AgentRunItem[]>([]);
  const [showRuns, setShowRuns] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [agentLoading, setAgentLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSidebar = useCallback(async () => {
    if (!user) return;
    try {
      const convList = await apiFetch<AIConversationItem[]>("/ai/conversations");
      setConversations(convList);
      if (!isRecruiter) {
        const [resList, runsList, jobsRes] = await Promise.all([
          apiFetch<ResumeItem[]>("/resumes").catch(() => []),
          apiFetch<AgentRunItem[]>("/agent/runs").catch(() => []),
          apiFetch<{ items: JobItem[] }>("/jobs?limit=30", { skipAuth: true }).catch(() => ({ items: [] })),
        ]);
        setResumes(resList);
        setAgentRuns(runsList);
        setJobs(jobsRes.items || []);
        if (!selectedJobId && jobsRes.items?.length) {
          setSelectedJobId(jobsRes.items[0].id);
        }
      }
    } catch {
      // ignore initial sidebar errors
    }
  }, [user, isRecruiter, selectedJobId]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function init() {
      try {
        const convList = await apiFetch<AIConversationItem[]>("/ai/conversations");
        if (active) setConversations(convList);
        if (!isRecruiter) {
          const [resList, runsList, jobsRes] = await Promise.all([
            apiFetch<ResumeItem[]>("/resumes").catch(() => []),
            apiFetch<AgentRunItem[]>("/agent/runs").catch(() => []),
            apiFetch<{ items: JobItem[] }>("/jobs?limit=30", { skipAuth: true }).catch(() => ({ items: [] })),
          ]);
          if (active) {
            setResumes(resList);
            setAgentRuns(runsList);
            setJobs(jobsRes.items || []);
            if (!prefillJobId && jobsRes.items?.length) {
              setSelectedJobId(jobsRes.items[0].id);
            }
          }
        }
      } catch {
        // ignore initial load errors
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user, isRecruiter, prefillJobId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  async function openConversation(convId: string) {
    setError("");
    try {
      const full = await apiFetch<AIConversationItem>(`/ai/conversations/${convId}`);
      setActiveConvId(full.id);
      setMessages(full.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversation.");
    }
  }

  async function archiveConversation(convId: string) {
    try {
      await apiFetch(`/ai/conversations/${convId}`, { method: "DELETE" });
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      await loadSidebar();
    } catch {
      // ignore
    }
  }

  async function sendMessage(textOverride?: string) {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;
    setError("");
    setNotice("");
    setSending(true);
    setStreamingText("");
    setActiveTool(null);

    const tempUserMsg: AIMessageItem = {
      id: `local-${Date.now()}`,
      role: "user",
      content: prompt,
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    if (!textOverride) setInput("");

    let assembled = "";
    try {
      await streamUnifiedAiChat(
        { message: prompt, conversation_id: activeConvId },
        (ev) => {
          if (ev.type === "message_start" && ev.conversation_id) {
            setActiveConvId(ev.conversation_id);
          } else if (ev.type === "tool_started" && ev.tool) {
            setActiveTool(ev.tool);
          } else if (ev.type === "text_delta" && ev.delta) {
            assembled += ev.delta;
            setStreamingText(assembled);
          } else if (ev.type === "message_complete" && ev.result) {
            setActiveConvId(ev.result.conversation_id);
            setMessages((prev) => [...prev, ev.result!.message]);
            setStreamingText("");
            setActiveTool(null);
            void loadSidebar();
          } else if (ev.type === "error") {
            setError(ev.error || "MAstry AI encountered an error.");
          }
        }
      );
    } catch (err) {
      try {
        const res = await apiFetch<{
          conversation_id: string;
          message: AIMessageItem;
        }>("/ai/chat", {
          method: "POST",
          body: JSON.stringify({ message: prompt, conversation_id: activeConvId }),
        });
        setActiveConvId(res.conversation_id);
        setMessages((prev) => [...prev, res.message]);
        void loadSidebar();
      } catch (innerErr) {
        setError(innerErr instanceof Error ? innerErr.message : err instanceof Error ? err.message : "AI request failed.");
      }
    } finally {
      setStreamingText("");
      setActiveTool(null);
      setSending(false);
    }
  }

  async function handleResumeUpload(file: File) {
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", file);
      await apiFetch("/resumes/upload", { method: "POST", body: form });
      setNotice(`Uploaded "${file.name}" as your default resume.`);
      await loadSidebar();
      await sendMessage(`I just uploaded my resume "${file.name}". Please audit it and share ATS and impact improvements.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function designCompanyResume() {
    if (!selectedJobId) {
      setError("Select a verified job first.");
      return;
    }
    setTailoring(true);
    setError("");
    setNotice("");
    try {
      const defaultRes = resumes.find((r) => r.is_default) || resumes[0];
      const version = await apiFetch<ResumeVersionItem>("/resumes/tailor", {
        method: "POST",
        body: JSON.stringify({
          job_id: selectedJobId,
          resume_id: defaultRes?.id || null,
        }),
      });
      setTailoredPreview(version);
      setNotice(`Designed company-tailored resume (ATS Score: ${version.ats_score}/100).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not design tailored resume.");
    } finally {
      setTailoring(false);
    }
  }

  async function autoApplyJob() {
    if (!selectedJobId) {
      setError("Select a verified job first.");
      return;
    }
    setAutoApplying(true);
    setError("");
    setNotice("");
    try {
      const defaultRes = resumes.find((r) => r.is_default) || resumes[0];
      const res = await apiFetch<{
        application_id: string;
        job_title: string;
        ats_score: number;
        status: string;
      }>("/agent/auto-apply", {
        method: "POST",
        body: JSON.stringify({
          job_id: selectedJobId,
          resume_id: defaultRes?.id || null,
          consented: true,
        }),
      });
      setNotice(
        `AI tailored your resume (ATS ${res.ats_score}/100) and auto-applied to "${res.job_title}"! Track it in Student Hub → Applications.`
      );
      await loadSidebar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI auto-apply failed.");
    } finally {
      setAutoApplying(false);
    }
  }

  async function downloadTailoredVersion(versionId: string, title: string) {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_V1}/resumes/versions/${versionId}/download`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] || `${title.slice(0, 40).replace(/[^a-zA-Z0-9_-]+/g, "-")}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download tailored resume.");
    }
  }

  async function runBatchAgent() {
    setAgentLoading(true);
    setError("");
    try {
      const promptText = input.trim() || "Find top 3 verified jobs matching my resume and tailor my resume for approval";
      const run = await apiFetch<AgentRunItem>("/agent/runs", {
        method: "POST",
        body: JSON.stringify({ prompt: promptText }),
      });
      setAgentRuns((prev) => [run, ...prev]);
      setShowRuns(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run matching workflow.");
    } finally {
      setAgentLoading(false);
    }
  }

  async function decideApproval(approvalId: string, approve: boolean) {
    try {
      await apiFetch(`/agent/approvals/${approvalId}/${approve ? "approve" : "reject"}`, {
        method: "POST",
      });
      setNotice(approve ? "Tailored application submitted!" : "Draft skipped.");
      await loadSidebar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update approval.");
    }
  }

  async function sendFeedback(messageId: string, rating: "up" | "down") {
    if (messageId.startsWith("local-")) return;
    try {
      await apiFetch(`/ai/feedback?message_id=${encodeURIComponent(messageId)}`, {
        method: "POST",
        body: JSON.stringify({ rating }),
      });
    } catch {
      // ignore duplicate feedback
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-[520px] animate-pulse rounded-3xl border border-[#DCE6F5] bg-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-10 shadow-sm">
          <div className="mastry-ribbon-gradient mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="mt-5 text-3xl font-extrabold text-[#061A48]">
            One Unified MAstry AI for Everything
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5A6B8C]">
            Sign in as a <strong>Student</strong> (ask anything, design company-specific resumes from
            your default resume with the best ATS score, and one-click auto-apply) or as a{" "}
            <strong>Recruiter</strong> (JD drafting, pipeline summaries, and interview rubrics).
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/ai"
              className="mastry-ribbon-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white"
            >
              Sign in to MAstry AI
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-5 py-2.5 text-sm font-bold text-[#061A48]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Thread History + AI Resume Builder & Auto-Apply Rail */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setActiveConvId(null);
                setMessages([]);
                setError("");
              }}
              className="mastry-ribbon-gradient flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              New Unified AI Thread
            </button>

            <div className="mt-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5A6B8C]">
              <History className="h-3.5 w-3.5" />
              Recent Threads
            </div>

            <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto">
              {conversations.length === 0 ? (
                <p className="py-2 text-xs text-[#5A6B8C]">No saved threads yet.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className={`group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs ${
                      activeConvId === c.id
                        ? "bg-[#EFF7FF] font-bold text-[#075BCC]"
                        : "text-[#2C3B59] hover:bg-[#F8FAFE]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      className="flex-1 truncate text-left"
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => void archiveConversation(c.id)}
                      aria-label="Archive conversation"
                      className="ml-1 opacity-60 hover:text-red-600 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {!isRecruiter && (
            <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-xs space-y-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#061A48]">
                  AI Resume Studio &amp; Auto-Apply
                </p>
                <p className="mt-0.5 text-[11px] text-[#5A6B8C]">
                  {resumes.length > 0
                    ? `Default: ${resumes.find((r) => r.is_default)?.file_name || resumes[0].file_name}`
                    : "Upload your default resume or AI will use your profile."}
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleResumeUpload(f);
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2 text-xs font-bold text-[#061A48] hover:bg-[#EFF7FF]"
              >
                <Upload className="h-3.5 w-3.5 text-[#075BCC]" />
                {uploading ? "Uploading..." : "Upload Default Resume (PDF/DOCX)"}
              </button>

              <div className="border-t border-[#EEF3FB] pt-3 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#495A7A]">
                  Target Verified Job
                </label>
                <select
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold text-[#061A48]"
                >
                  {jobs.length === 0 ? (
                    <option value="">No live jobs posted yet</option>
                  ) : (
                    jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} — {j.company_name}
                      </option>
                    ))
                  )}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={tailoring || !selectedJobId}
                    onClick={() => void designCompanyResume()}
                    className="flex items-center justify-center gap-1 rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF] py-2 text-[11px] font-bold text-[#075BCC] hover:bg-[#DCEBFF] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {tailoring ? "Designing..." : "Design Resume"}
                  </button>
                  <button
                    type="button"
                    disabled={autoApplying || !selectedJobId}
                    onClick={() => void autoApplyJob()}
                    className="mastry-ribbon-gradient flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold text-white disabled:opacity-50"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    {autoApplying ? "Applying..." : "Auto-Apply"}
                  </button>
                </div>

                {tailoredPreview && (
                  <div className="rounded-xl border border-[#079BEA]/40 bg-[#F8FAFE] p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#061A48] line-clamp-1">
                        {tailoredPreview.title}
                      </span>
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-800">
                        ATS {tailoredPreview.ats_score}/100
                      </span>
                    </div>
                    <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white p-2 font-mono text-[10px] text-[#2C3B59]">
                      {tailoredPreview.content_markdown}
                    </pre>
                    <button
                      type="button"
                      onClick={() => void downloadTailoredVersion(tailoredPreview.id, tailoredPreview.title)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#075BCC] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Tailored Resume
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-[#EEF3FB] pt-3 space-y-2">
                <button
                  type="button"
                  disabled={agentLoading}
                  onClick={() => void runBatchAgent()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DCE6F5] bg-white py-2 text-xs font-bold text-[#061A48] hover:bg-[#EFF7FF]"
                >
                  <Wrench className="h-3.5 w-3.5 text-[#075BCC]" />
                  {agentLoading ? "Matching jobs..." : "Batch AI Match & Review Queue"}
                </button>
                {agentRuns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowRuns((s) => !s)}
                    className="w-full text-center text-[11px] font-bold text-[#075BCC] hover:underline"
                  >
                    {showRuns ? "Hide Review Queue" : `Show Review Queue (${agentRuns.length})`}
                  </button>
                )}
                {showRuns && agentRuns.slice(0, 2).map((run) => (
                  <div key={run.id} className="rounded-xl bg-[#F8FAFE] p-2.5 text-[11px]">
                    <p className="font-bold text-[#061A48] line-clamp-1">{run.prompt}</p>
                    {run.approvals.map((ap) => (
                      <div key={ap.approval_id} className="mt-2 rounded-lg border border-[#DCE6F5] bg-white p-2">
                        <p className="font-bold text-[#061A48]">{ap.job_title}</p>
                        <p className="font-mono text-[10px] text-[#075BCC]">
                          ATS {ap.ats_score}% · {ap.status}
                        </p>
                        {ap.status === "pending" && (
                          <div className="mt-1.5 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void decideApproval(ap.approval_id, true)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve &amp; Apply
                            </button>
                            <button
                              type="button"
                              onClick={() => void decideApproval(ap.approval_id, false)}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700"
                            >
                              <XCircle className="h-3 w-3" /> Skip
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main Unified Chat Canvas */}
        <section className="flex h-[calc(100vh-11rem)] min-h-[580px] flex-col rounded-3xl border border-[#DCE6F5] bg-white shadow-sm lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#EEF3FB] px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="mastry-ribbon-gradient flex h-10 w-10 items-center justify-center rounded-2xl text-white">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-extrabold text-[#061A48]">MAstry AI — Unified Studio</h1>
                <p className="text-xs text-[#5A6B8C]">
                  {isRecruiter
                    ? "One AI for JD drafting, candidate insights, pipeline health & interview planning"
                    : "Ask any question, design company-tailored resumes (best ATS), or auto-apply in one place"}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#EFF7FF] px-3 py-1 text-[11px] font-bold uppercase text-[#075BCC]">
              {isRecruiter ? "Recruiter Mode" : "Student Mode"}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {messages.length === 0 && !streamingText ? (
              <div className="mx-auto max-w-2xl py-8 text-center">
                <Sparkles className="mx-auto h-9 w-9 text-[#079BEA]" />
                <h2 className="mt-3 text-xl font-extrabold text-[#061A48]">
                  Ask anything—one AI handles your entire workflow
                </h2>
                <p className="mt-1 text-xs text-[#5A6B8C]">
                  Ask questions here, or use the AI Resume Studio on the left to tailor your resume
                  for any company and auto-apply.
                </p>
                <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                  {quickPrompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void sendMessage(p)}
                      className="rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-3.5 text-xs font-semibold text-[#061A48] transition hover:border-[#075BCC] hover:bg-[#EFF7FF]"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#061A48] text-white"
                          : "border border-[#DCE6F5] bg-[#F8FAFE] text-[#111F3F]"
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {m.sources && m.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#DCE6F5] pt-2">
                          {m.sources.map((s, idx) => (
                            <span
                              key={`${s.title}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#075BCC]"
                            >
                              <FileText className="h-3 w-3" /> {s.title}
                            </span>
                          ))}
                        </div>
                      )}
                      {m.role === "assistant" && !m.id.startsWith("local-") && (
                        <div className="mt-2 flex items-center gap-2 text-[#5A6B8C]">
                          <button
                            type="button"
                            onClick={() => void sendFeedback(m.id, "up")}
                            aria-label="Helpful"
                            className="hover:text-emerald-600"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void sendFeedback(m.id, "down")}
                            aria-label="Not helpful"
                            className="hover:text-red-600"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {(activeTool || streamingText) && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl border border-[#DCE6F5] bg-[#EFF7FF]/60 px-4 py-3 text-sm text-[#111F3F]">
                      {activeTool && (
                        <p className="mb-1.5 inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#075BCC]">
                          <Wrench className="h-3 w-3" /> Using {activeTool}...
                        </p>
                      )}
                      <div className="whitespace-pre-wrap">{streamingText || "Thinking..."}</div>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          {notice && (
            <div className="mx-6 mb-2 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
            </div>
          )}
          {error && (
            <div className="mx-6 mb-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-[#EEF3FB] p-4"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-2 focus-within:border-[#075BCC]">
              {!isRecruiter && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload resume for MAstry AI"
                  className="rounded-xl p-2 text-[#5A6B8C] hover:bg-white hover:text-[#075BCC]"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
              )}
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  isRecruiter
                    ? "Ask MAstry AI to draft a JD, inspect applicants, or plan interviews..."
                    : "Ask any question, or click Design Resume / Auto-Apply on the left..."
                }
                className="max-h-36 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[#061A48] outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="mastry-ribbon-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending" : "Send"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export default function UnifiedAiPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-12"><div className="h-[520px] animate-pulse rounded-3xl bg-white" /></div>}>
      <UnifiedAiInner />
    </Suspense>
  );
}
