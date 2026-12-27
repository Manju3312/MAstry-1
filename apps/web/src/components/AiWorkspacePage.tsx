"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileText,
  LayoutGrid,
  Mail,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { AiMarkdown } from "@/components/AiMarkdown";
import {
  AiWorkspaceTools,
} from "@/components/AiWorkspaceTools";
import {
  type AgentRunItem,
  type AIConversationItem,
  type AICoverLetterItem,
  type AILearningItem,
  type AIMemoryItem,
  type AIMessageItem,
  type AIPracticeTestItem,
  type AIUsageSummary,
  API_V1,
  apiFetch,
  getStoredToken,
  isRecruiterAccount,
  type JobItem,
  type ResumeItem,
  type SpecialistAgentItem,
  streamUnifiedAiChat,
} from "@/lib/api";

const WELCOME_SUGGESTIONS = [
  { id: "jobs", label: "Discover Suitable Roles", prompt: "Find suitable jobs for me based on my profile and skills" },
  { id: "resume", label: "Optimize My Resume", prompt: "Help me build or improve my resume to be more ATS-friendly" },
  { id: "learn", label: "Master a Subject", prompt: "Teach me a new subject step by step" },
  { id: "exams", label: "Exam Preparation", prompt: "Help me prepare for my upcoming examinations" },
  { id: "code", label: "Technical Problem-Solving", prompt: "Help me write and debug code" },
  { id: "project", label: "Project Architecture", prompt: "Guide me through building a software project" },
  { id: "interview", label: "Interview Readiness", prompt: "Help me prepare for job interviews" },
  { id: "profile", label: "Profile Assessment", prompt: "Analyze my career profile and suggest improvements" },
];

const FOLLOW_UP_MAP: Record<string, string[]> = {
  "resume-optimizer": [
    "Give me 3 ATS-safe bullet rewrites for my strongest project",
    "Which keywords from my target JD are missing from my profile?",
  ],
  "job-matching": [
    "Which mandatory requirements are still marked unknown?",
    "Suggest a 2-week plan to close my top skill gap",
  ],
  "job-discovery": [
    "Check my eligibility for the top open role listed",
    "Compare deadlines and required skills across these roles",
  ],
  "application-agent": [
    "Preview every field and document before I approve applying",
    "Help me draft concise answers to screening questions",
  ],
  tutor: [
    "Give me a quick 1-question exercise to test my understanding",
    "Explain this with a simpler analogy and real-world example",
  ],
  "exam-prep": [
    "Evaluate my answer and explain any mistake step by step",
    "Give me 3 harder practice MCQs on this topic",
  ],
  coding: [
    "Write unit tests covering edge cases for this solution",
    "Review this code for security risks and complexity",
  ],
  interview: [
    "Evaluate my previous answer and ask the next question",
    "Give me a stronger STAR-structured example answer",
  ],
  "project-builder": [
    "Draft the REST API endpoints and validation rules next",
    "Write a concise README outline with setup instructions",
  ],
  default: [
    "Break this down into concrete next steps I can do today",
    "Check my MHAstry profile or open jobs related to this",
  ],
};

export type AiRouteTab = "chat" | "resumes" | "cover-letters" | "exams" | "approvals" | "memory" | "learning";

function MastryAiInner({ routeTab = "chat" }: { routeTab?: AiRouteTab }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefillPrompt = searchParams.get("prompt") || "";
  const prefillAgent = searchParams.get("agent") || "orchestrator";
  const prefillJobId = searchParams.get("jobId") || "";

  const isRecruiter = isRecruiterAccount(user);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workspaceExpanded, setWorkspaceExpanded] = useState(routeTab !== "chat");
  const [conversationSearch, setConversationSearch] = useState("");
  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const activeTab = routeTab;
  const [agents, setAgents] = useState<SpecialistAgentItem[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<string>(prefillAgent || "orchestrator");

  const [conversations, setConversations] = useState<AIConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessageItem[]>([]);
  const [input, setInput] = useState(prefillPrompt);
  const [streaming, setStreaming] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [activityStatus, setActivityStatus] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Attachment state (multimodal extraction)
  const [attachment, setAttachment] = useState<{ file_name: string; excerpt: string } | null>(null);
  const [extractingFile, setExtractingFile] = useState(false);

  // Workspace tool data
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [agentRuns, setAgentRuns] = useState<AgentRunItem[]>([]);
  const [memories, setMemories] = useState<AIMemoryItem[]>([]);
  const [learning, setLearning] = useState<AILearningItem[]>([]);
  const [tests, setTests] = useState<AIPracticeTestItem[]>([]);
  const [coverLetters, setCoverLetters] = useState<AICoverLetterItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(prefillJobId);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [usage, setUsage] = useState<AIUsageSummary | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>("");
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string>("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);
  const workspaceLoadedRef = useRef(false);

  // Core chat data only: agents (sidebar), conversations (sidebar), usage (header).
  // Everything else is lazy-loaded when a workspace tab is opened.
  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    try {
      const [agentRes, convList, memList, learnList, testList, jobsRes, usageRes] = await Promise.all([
        apiFetch<{ agents: SpecialistAgentItem[] }>("/ai/agents").catch(() => ({ agents: [] })),
        apiFetch<AIConversationItem[]>("/ai/conversations").catch(() => []),
        apiFetch<AIMemoryItem[]>("/ai/memory").catch(() => []),
        apiFetch<AILearningItem[]>("/ai/learning").catch(() => []),
        apiFetch<AIPracticeTestItem[]>("/ai/practice-tests").catch(() => []),
        apiFetch<{ items: JobItem[] }>("/jobs?limit=30", { skipAuth: true }).catch(() => ({ items: [] })),
        apiFetch<AIUsageSummary>("/ai/usage").catch(() => null),
      ]);
      setAgents(agentRes.agents || []);
      setConversations(convList || []);
      setMemories(memList || []);
      setLearning(learnList || []);
      setTests(testList || []);
      setJobs(jobsRes.items || []);
      setUsage(usageRes);
      if (!isRecruiter) {
        const [resList, runList, clList] = await Promise.all([
          apiFetch<ResumeItem[]>("/resumes").catch(() => []),
          apiFetch<AgentRunItem[]>("/agent/runs").catch(() => []),
          apiFetch<AICoverLetterItem[]>("/ai/cover-letters").catch(() => []),
        ]);
        setResumes(resList || []);
        setAgentRuns(runList || []);
        setCoverLetters(clList || []);
      }
    } catch {
      // ignore transient network errors
    }
  }, [user, isRecruiter]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const [agentRes, convList, usageRes] = await Promise.all([
          apiFetch<{ agents: SpecialistAgentItem[] }>("/ai/agents").catch(() => ({ agents: [] })),
          apiFetch<AIConversationItem[]>("/ai/conversations").catch(() => []),
          apiFetch<AIUsageSummary>("/ai/usage").catch(() => null),
        ]);
        if (!active) return;
        setAgents(agentRes.agents || []);
        setConversations(convList || []);
        setUsage(usageRes);
      } catch {
        // ignore transient network errors
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  // Lazy-load heavy workspace data only when a non-chat tab is opened.
  useEffect(() => {
    if (!user || activeTab === "chat" || workspaceLoadedRef.current) return;
    workspaceLoadedRef.current = true;
    void loadWorkspaceData();
  }, [user, activeTab, loadWorkspaceData]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const activeAgent: SpecialistAgentItem =
    agents.find((a) => a.id === activeAgentId) ||
    agents[0] || {
      id: "orchestrator",
      name: "MHAstry AI (Auto)",
      group: "Core",
      description: "Unified AI assistant routing across all career, learning, coding, and hiring specialists.",
      quick_prompts: [
        "Audit my default resume and suggest top 5 improvements",
        "Teach me Binary Search Trees step-by-step like a beginner",
        "Match my skills to open verified MHAstry jobs",
        "Create a 5-question practice test on SQL joins & indexing",
      ],
    };

  function startNewChat(agentId?: string) {
    setActiveConvId(null);
    setMessages([]);
    setAttachment(null);
    setError("");
    setNotice("");
    if (agentId) setActiveAgentId(agentId);
    if (activeTab !== "chat") router.push("/ai");
  }

  async function openConversation(convId: string) {
    setError("");
    if (activeTab !== "chat") router.push("/ai");
    try {
      const full = await apiFetch<AIConversationItem & { agent_id?: string }>(`/ai/conversations/${convId}`);
      setActiveConvId(full.id);
      if (full.agent_id) setActiveAgentId(full.agent_id);
      setMessages(full.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversation.");
    }
  }

  async function deleteConversation(convId: string, e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await apiFetch(`/ai/conversations/${convId}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) startNewChat();
    } catch {
      // noop
    }
  }

  async function handleFileUpload(file: File) {
    setExtractingFile(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const token = getStoredToken();
      const res = await fetch(`${API_V1}/ai/attachments/extract`, {
        method: "POST",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not read attached file.");
      setAttachment({ file_name: data.file_name, excerpt: data.excerpt });
    } catch (err) {
      setError(err instanceof Error ? err.message : "File attachment failed.");
    } finally {
      setExtractingFile(false);
    }
  }

  async function sendMessage(overrideText?: string) {
    const rawText = (overrideText ?? input).trim();
    if (!rawText || streaming) return;
    if (activeTab !== "chat") router.push("/ai");
    setError("");
    setNotice("");

    const promptText = attachment
      ? `${rawText}\n\n[Attached file: ${attachment.file_name}]\n${attachment.excerpt}`
      : rawText;

    seqRef.current += 1;
    const tempUserId = `u-${seqRef.current}`;
    seqRef.current += 1;
    const tempAiId = `a-${seqRef.current}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: "user", content: rawText },
      { id: tempAiId, role: "assistant", content: "" },
    ]);
    setInput("");
    setAttachment(null);
    setStreaming(true);
    setActiveTool(null);
    setActivityStatus("Thinking...");
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = `req-${seqRef.current}-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : "msg"}`;
    activeRequestIdRef.current = reqId;
    setLastFailedPrompt("");

    try {
      await streamUnifiedAiChat(
        { message: promptText, conversation_id: activeConvId, agent_id: activeAgentId, request_id: reqId },
        (ev) => {
          if (ev.type === "message_start" && ev.conversation_id) {
            setActiveConvId(ev.conversation_id);
          } else if (ev.type === "tool_started" && ev.tool) {
            setActiveTool(ev.tool);
            // Map tool names to human-readable activity statuses
            const statusMap: Record<string, string> = {
              "search_jobs": "Searching MHAstry jobs...",
              "get_job_details": "Reading job details...",
              "calculate_job_eligibility": "Comparing eligibility...",
              "get_my_profile": "Reading your profile...",
              "get_my_resumes": "Reading your resume...",
              "analyze_resume_ats": "Analyzing resume ATS score...",
              "tailor_resume": "Tailoring your resume...",
              "get_my_applications": "Reading your applications...",
              "get_my_interviews": "Reading your interviews...",
              "get_learning_progress": "Reading learning progress...",
              "search_platform_documentation": "Retrieving knowledge...",
              "get_recruiter_pipeline": "Reading recruiter pipeline...",
              "get_my_org_jobs": "Reading organization jobs...",
              "get_recent_applicants": "Reading recent applicants...",
            };
            setActivityStatus(statusMap[ev.tool] || `Using ${ev.tool}...`);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAiId
                  ? { ...m, tools_used: Array.from(new Set([...(m.tools_used || []), ev.tool!])) }
                  : m
              )
            );
          } else if (ev.type === "text_delta" && ev.delta) {
            setActiveTool(null);
            setActivityStatus("Generating response...");
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAiId ? { ...m, content: m.content + ev.delta } : m))
            );
          } else if (ev.type === "source" && ev.sources) {
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAiId ? { ...m, sources: ev.sources } : m))
            );
          } else if (ev.type === "message_complete" && ev.result) {
            const toolsUsed = ev.result.tools_used || (ev.result.tool_used ? [ev.result.tool_used] : []);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAiId
                  ? { ...ev.result!.message, tools_used: toolsUsed.length > 0 ? toolsUsed : m.tools_used }
                  : m
              )
            );
            setActiveConvId(ev.result.conversation_id);
            setActiveTool(null);
            setActivityStatus("");
          } else if (ev.type === "cancelled") {
            setNotice("Generation cancelled.");
            setActiveTool(null);
            setActivityStatus("");
          } else if (ev.type === "error") {
            setError(ev.error || "MHAstry AI encountered an error.");
            setLastFailedPrompt(rawText);
            setActiveTool(null);
            setActivityStatus("");
          }
        },
        controller.signal
      );
      // Light refresh: only the sidebar conversation list changed; workspace
      // tab data is fetched lazily when those tabs are opened.
      apiFetch<AIConversationItem[]>("/ai/conversations")
        .then((list) => setConversations(list || []))
        .catch(() => {});
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setNotice("Response stopped.");
      } else {
        setError(err instanceof Error ? err.message : "Could not reach MHAstry AI.");
        setLastFailedPrompt(rawText);
        setMessages((prev) => prev.filter((m) => m.id !== tempAiId || m.content.trim().length > 0));
      }
    } finally {
      abortRef.current = null;
      activeRequestIdRef.current = null;
      setStreaming(false);
      setActiveTool(null);
      setActivityStatus("");
    }
  }

  function stopStreaming() {
    const rid = activeRequestIdRef.current;
    if (rid) {
      void apiFetch("/ai/chat/cancel", {
        method: "POST",
        body: JSON.stringify({ request_id: rid }),
      }).catch(() => {});
    }
    abortRef.current?.abort();
  }

  async function submitEditedMessage(msgId: string) {
    const clean = editingText.trim();
    if (!clean || streaming) return;
    setEditingMsgId(null);
    void msgId;
    setError("");
    await sendMessage(clean);
  }

  async function regenerateLastResponse() {
    if (streaming) return;
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    // Remove the last assistant message to avoid duplication
    setMessages((prev) => {
      const lastIdx = prev.length - 1;
      if (lastIdx >= 0 && prev[lastIdx].role === "assistant") {
        return prev.slice(0, lastIdx);
      }
      return prev;
    });
    await sendMessage(lastUser.content);
  }

  async function sendFeedback(messageId: string, rating: "up" | "down") {
    try {
      await apiFetch(`/ai/feedback?message_id=${encodeURIComponent(messageId)}`, {
        method: "POST",
        body: JSON.stringify({ rating }),
      });
      setNotice("Feedback saved.");
    } catch {
      // ignore temp messages
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-[560px] animate-pulse rounded-3xl bg-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="rounded-3xl border border-[#E7E7F1] bg-white p-10 shadow-[0_12px_36px_rgba(18,18,36,0.06)] space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1C48] text-[#F6D67B] shadow-md">
            <Sparkles className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#275DF5]">Unified Intelligence</p>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#121224] sm:text-3xl">MHAstry AI Workspace</h1>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-[#474D6A]">
              Sign in to access one unified AI assistant for career strategy, academic mastery,
              technical guidance, resume optimization, interview preparation, and talent screening.
            </p>
          </div>
          <Link
            href="/login?next=/ai"
            className="inline-flex items-center justify-center rounded-full bg-[#275DF5] px-7 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E4AD4]"
          >
            Sign in to MHAstry AI
          </Link>
        </div>
      </div>
    );
  }

  const groupedConversations = conversations.reduce<Record<string, AIConversationItem[]>>((acc, conv) => {
    const date = new Date(conv.updated_at || "2024-01-01");
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    let group = "Older";
    if (date >= today) group = "Today";
    else if (date >= yesterday) group = "Yesterday";
    else if (date >= weekAgo) group = "Previous 7 Days";

    (acc[group] = acc[group] || []).push(conv);
    return acc;
  }, {});

  return (
    <div className="relative flex h-[calc(100vh-72px)] overflow-hidden bg-[#F7F8FA]">
      {/* Mobile backdrop for sidebar drawer */}
      {(sidebarOpen || sidebarDrawerOpen) && (
        <div
          className="fixed inset-0 z-20 bg-[#121224]/30 backdrop-blur-[1px] md:hidden"
          onClick={() => { setSidebarOpen(false); setSidebarDrawerOpen(false); }}
          aria-hidden="true"
        />
      )}
      {/* Clean Executive Light Left Sidebar (Claude / Linear Enterprise Style) */}
      {(sidebarOpen || sidebarDrawerOpen) && (
        <aside className="fixed inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-[#E7E7F1] bg-white text-[#121224] md:static md:z-auto">
          {/* Sidebar Header */}
          <div className="flex items-center justify-between border-b border-[#F0F1F6] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0B1C48] text-[#F6D67B]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-extrabold leading-tight text-[#121224]">MHAstry AI</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#717B9E]">Unified Workspace</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setSidebarOpen(false); setSidebarDrawerOpen(false); }}
              title="Collapse sidebar"
              className="rounded-lg p-1.5 text-[#717B9E] transition hover:bg-[#F7F8FA] hover:text-[#121224]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* Primary New Chat Pill */}
          <div className="p-3">
            <button
              type="button"
              onClick={() => { startNewChat(); setSidebarDrawerOpen(false); }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#275DF5] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              New Conversation
            </button>
          </div>

          {/* Conversation Search */}
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#717B9E]" />
              <input
                type="text"
                value={conversationSearch}
                onChange={(e) => setConversationSearch(e.target.value)}
                placeholder="Search conversations…"
                className="w-full rounded-full border border-[#E7E7F1] bg-[#F7F8FA] py-2 pl-9 pr-3 text-xs text-[#121224] placeholder-[#717B9E] outline-none transition focus:border-[#275DF5] focus:bg-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
            {/* Workspace Tools Navigation */}
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setWorkspaceExpanded(!workspaceExpanded)}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#717B9E] transition hover:bg-[#F7F8FA] hover:text-[#121224]"
              >
                <span className="inline-flex items-center gap-2">
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Workspace
                </span>
                {workspaceExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
              {workspaceExpanded && (
                <div className="ml-2 space-y-0.5 border-l border-[#E7E7F1] pl-2.5">
                  {!isRecruiter && (
                    <>
                      <Link
                        href="/ai/resumes"
                        onClick={() => setSidebarDrawerOpen(false)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${activeTab === "resumes" ? "bg-[#EEF4FF] text-[#275DF5]" : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"}`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        My Resumes
                      </Link>
                      <Link
                        href="/ai/cover-letters"
                        onClick={() => setSidebarDrawerOpen(false)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${activeTab === "cover-letters" ? "bg-[#EEF4FF] text-[#275DF5]" : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"}`}
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Cover Letters
                      </Link>
                      <Link
                        href="/ai/exams"
                        onClick={() => setSidebarDrawerOpen(false)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${activeTab === "exams" ? "bg-[#EEF4FF] text-[#275DF5]" : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"}`}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Assessments
                      </Link>
                      <Link
                        href="/ai/approvals"
                        onClick={() => setSidebarDrawerOpen(false)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${activeTab === "approvals" ? "bg-[#EEF4FF] text-[#275DF5]" : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"}`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Application Approvals
                      </Link>
                    </>
                  )}
                  <Link
                    href="/ai/memory"
                    onClick={() => setSidebarDrawerOpen(false)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${activeTab === "memory" ? "bg-[#EEF4FF] text-[#275DF5]" : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"}`}
                  >
                    <Brain className="h-3.5 w-3.5" />
                    Memory
                  </Link>
                  <Link
                    href="/ai/learning"
                    onClick={() => setSidebarDrawerOpen(false)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${activeTab === "learning" ? "bg-[#EEF4FF] text-[#275DF5]" : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"}`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Study Plans
                  </Link>
                </div>
              )}
            </div>

            {/* Recent Conversations */}
            <div className="space-y-3 border-t border-[#F0F1F6] pt-3">
              {Object.entries(groupedConversations).map(([group, convs]) => {
                const filtered = convs.filter(c => c.title?.toLowerCase().includes(conversationSearch.toLowerCase()));
                if (filtered.length === 0) return null;
                return (
                  <div key={group} className="space-y-0.5">
                    <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#717B9E]">
                      {group}
                    </p>
                    {filtered.slice(0, 6).map((c) => (
                      <div
                        key={c.id}
                        onClick={() => { openConversation(c.id); setSidebarDrawerOpen(false); }}
                        className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                          activeConvId === c.id && activeTab === "chat"
                            ? "bg-[#EEF4FF] font-bold text-[#275DF5]"
                            : "font-medium text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"
                        }`}
                      >
                        <span className="truncate">{c.title || "Conversation"}</span>
                        <button
                          type="button"
                          onClick={(e) => void deleteConversation(c.id, e)}
                          className="text-[#717B9E] opacity-0 transition hover:text-red-500 group-hover:opacity-100"
                          title="Delete conversation"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}
              {Object.values(groupedConversations).flat().filter(c => c.title?.toLowerCase().includes(conversationSearch.toLowerCase())).length === 0 && conversationSearch && (
                <p className="px-2.5 py-1 text-[11px] text-[#717B9E]">No matching conversations.</p>
              )}
            </div>
          </div>

          {/* User Identity Card */}
          <div className="border-t border-[#F0F1F6] p-3">
            <div className="flex items-center gap-2.5 rounded-2xl bg-[#F7F8FA] px-3 py-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B1C48] text-xs font-extrabold text-[#F6D67B]">
                {(user?.full_name || "U")[0]?.toUpperCase() || <User className="h-4 w-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#121224]">{user?.full_name || "User"}</p>
                <p className="truncate text-[10px] text-[#717B9E]">{user?.email || ""}</p>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Collapsed Sidebar (Minimal Icon Rail) */}
      {!sidebarOpen && (
        <aside className="hidden w-14 shrink-0 flex-col items-center gap-2 border-r border-[#E7E7F1] bg-white py-3 md:flex">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            title="Open sidebar"
            className="rounded-xl p-2 text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => startNewChat()}
            title="New Conversation"
            className="rounded-xl bg-[#EEF4FF] p-2 text-[#275DF5] hover:bg-[#DCE8FF]"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </button>
          <div className="flex-1" />
          <Link
            href="/ai/memory"
            title="Memory & Preferences"
            className="rounded-xl p-2 text-[#717B9E] hover:bg-[#F7F8FA] hover:text-[#121224]"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </aside>
      )}

      {/* Main Executive Center Pane */}
      <main className="flex flex-1 flex-col overflow-hidden bg-white">
        {/* Refined Top Workspace Bar */}
        <header className="flex items-center justify-between border-b border-[#E7E7F1] bg-white/95 px-4 py-2.5 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Open sidebar"
                className="rounded-lg p-1.5 text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              <div>
                <h1 className="text-sm font-extrabold leading-tight text-[#121224]">
                  {activeTab === "chat"
                    ? activeAgent.name
                    : activeTab === "resumes"
                      ? "Resume Studio"
                      : activeTab === "cover-letters"
                        ? "Cover Letters"
                        : activeTab === "exams"
                          ? "Assessments"
                          : activeTab === "approvals"
                            ? "Application Approvals"
                            : activeTab === "memory"
                              ? "Memory & Context"
                              : "Study Plans"}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarDrawerOpen(true)}
              className="rounded-lg p-2 text-[#474D6A] hover:bg-[#F7F8FA] md:hidden"
              title="Open menu"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-1 md:flex">
              {usage && (
                <span
                  title={`30-day usage: ${usage.messages_30d} msgs, ${usage.tokens_30d} tokens, est. $${usage.estimated_cost_usd_30d.toFixed(4)}`}
                  className="mr-2 rounded-full border border-[#E7E7F1] bg-[#F7F8FA] px-3 py-1 font-mono text-[10px] font-semibold text-[#717B9E]"
                >
                  {usage.tokens_30d.toLocaleString()} tok · ${usage.estimated_cost_usd_30d.toFixed(3)}
                </span>
              )}
              <Link
                href="/ai"
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${activeTab === "chat" ? "bg-[#121224] text-white" : "text-[#474D6A] hover:bg-[#F7F8FA]"}`}
              >
                Chat
              </Link>
              {!isRecruiter && (
                <Link
                  href="/ai/resumes"
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${activeTab === "resumes" ? "bg-[#121224] text-white" : "text-[#474D6A] hover:bg-[#F7F8FA]"}`}
                >
                  Resumes
                </Link>
              )}
              <Link
                href="/ai/memory"
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${activeTab === "memory" ? "bg-[#121224] text-white" : "text-[#474D6A] hover:bg-[#F7F8FA]"}`}
              >
                Memory
              </Link>
              <Link
                href="/ai/learning"
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${activeTab === "learning" ? "bg-[#121224] text-white" : "text-[#474D6A] hover:bg-[#F7F8FA]"}`}
              >
                Learning
              </Link>
            </div>
          </div>
        </header>

        {(error || notice) && (
          <div className={`mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold sm:mx-6 ${
            error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}>
            <span>{error || notice}</span>
            <div className="flex items-center gap-2">
              {error && lastFailedPrompt && !streaming && (
                <button
                  type="button"
                  onClick={() => void sendMessage(lastFailedPrompt)}
                  className="rounded-full border border-red-200 bg-white px-3 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
                >
                  Retry
                </button>
              )}
              <button type="button" onClick={() => { setError(""); setNotice(""); }}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Content: Either Editorial Chat Stream OR Dedicated Tool Panel */}
        {activeTab !== "chat" ? (
          <div className="flex-1 overflow-y-auto bg-[#F7F8FA]">
            <AiWorkspaceTools
              activeTab={activeTab}
              jobs={jobs}
              resumes={resumes}
              agentRuns={agentRuns}
              memories={memories}
              learning={learning}
              tests={tests}
              coverLetters={coverLetters}
              selectedJobId={selectedJobId}
              onSelectJobId={setSelectedJobId}
              onRefreshAll={loadWorkspaceData}
              onNotice={(m) => { setError(""); setNotice(m); }}
              onError={(m) => { setNotice(""); setError(m); }}
            />
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-6">
              <div className="mx-auto max-w-3xl space-y-6">
                {messages.length === 0 ? (
                  <div className="py-12 text-center sm:py-16">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1C48] text-[#F6D67B] shadow-[0_12px_28px_rgba(11,28,72,0.2)]">
                      <Sparkles className="h-7 w-7" />
                    </div>
                    <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#275DF5]">
                      MHAstry Unified AI
                    </p>
                    <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#121224] sm:text-3xl">
                      How may I assist you today?
                    </h2>
                    <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#474D6A]">
                      Your unified intelligence workspace for career advancement, academic mastery, resume optimization, and hiring workflows.
                    </p>

                    <div className="mt-9 grid gap-3 text-left sm:grid-cols-2 lg:grid-cols-4">
                      {WELCOME_SUGGESTIONS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void sendMessage(s.prompt)}
                          className="group flex flex-col justify-between rounded-2xl border border-[#E7E7F1] bg-[#F7F8FA]/70 p-4 text-left transition hover:-translate-y-0.5 hover:border-[#275DF5]/40 hover:bg-white hover:shadow-[0_10px_24px_rgba(18,18,36,0.06)]"
                        >
                          <span className="text-xs font-bold leading-snug text-[#121224] group-hover:text-[#275DF5]">
                            {s.label}
                          </span>
                          <span className="mt-2.5 text-[11px] font-semibold text-[#717B9E] group-hover:text-[#275DF5]">
                            Start →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m, msgIdx) => {
                    const isLastAssistant =
                      m.role === "assistant" && msgIdx === messages.length - 1;
                    const followUps = FOLLOW_UP_MAP[activeAgentId] || FOLLOW_UP_MAP.default;
                    return (
                    <div key={m.id} className="space-y-3">
                    <div
                      className={`flex ${m.role === "user" ? "justify-end" : "justify-start gap-3"}`}
                    >
                      {m.role === "assistant" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1C48] text-[#F6D67B] shadow-xs">
                          <Sparkles className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`max-w-[min(88%,820px)] text-sm leading-relaxed ${
                          m.role === "user"
                            ? "rounded-2xl rounded-tr-sm bg-[#0B1C48] px-4 py-3 text-white shadow-xs"
                            : "flex-1 bg-transparent px-1 py-0.5 text-[#121224]"
                        }`}
                      >
                        {m.role === "assistant" ? (
                          m.content ? (
                            <AiMarkdown content={m.content} />
                          ) : (
                            <span className="text-xs text-[#5A6B8C]">{streaming ? "Thinking..." : ""}</span>
                          )
                        ) : editingMsgId === m.id ? (
                          <div className="space-y-2 min-w-[240px]">
                            <textarea
                              rows={2}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full rounded-lg bg-white/15 p-2 text-xs text-white outline-none"
                            />
                            <div className="flex gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded px-2 py-1 text-[10px] bg-white/10 hover:bg-white/20"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void submitEditedMessage(m.id)}
                                className="rounded px-2 py-1 text-[10px] font-bold bg-[#079BEA] text-white"
                              >
                                Save &amp; Send
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="group flex items-start gap-2">
                            <div className="whitespace-pre-wrap">{m.content}</div>
                            {!streaming && (
                              <button
                                type="button"
                                title="Edit & resubmit"
                                onClick={() => { setEditingMsgId(m.id); setEditingText(m.content); }}
                                className="opacity-0 group-hover:opacity-100 mt-0.5 text-blue-200 hover:text-white transition"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                        {m.tools_used && m.tools_used.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EEF3FB] pt-2">
                            {m.tools_used.map((tn) => (
                              <span
                                key={tn}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
                              >
                                <Wrench className="h-2.5 w-2.5" />
                                {tn}
                              </span>
                            ))}
                          </div>
                        )}
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EEF3FB] pt-2">
                            {m.sources.map((s, idx) => (
                              <span
                                key={idx}
                                title={`${s.category}${s.version ? ` v${s.version}` : ""}${typeof s.similarity === "number" ? ` · relevance ${Math.round(s.similarity * 100)}%` : ""}`}
                                className="rounded-md bg-[#EFF7FF] px-2 py-0.5 text-[10px] font-bold text-[#075BCC]"
                              >
                                {s.title}
                              </span>
                            ))}
                          </div>
                        )}
                        {m.role === "assistant" && m.content && !m.id.startsWith("a-") && (
                          <div className="mt-3 flex items-center gap-3 text-[#5A6B8C]">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(m.content);
                                setCopiedId(m.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] hover:text-[#075BCC]"
                              title="Copy response"
                            >
                              {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                              {copiedId === m.id ? "Copied" : "Copy"}
                            </button>
                            {isLastAssistant && !streaming && (
                              <button
                                type="button"
                                onClick={() => void regenerateLastResponse()}
                                className="inline-flex items-center gap-1 text-[11px] hover:text-[#075BCC]"
                                title="Regenerate response"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Regenerate
                              </button>
                            )}
                            <button type="button" onClick={() => void sendFeedback(m.id, "up")} className="hover:text-emerald-600" title="Helpful">
                              <ThumbsUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => void sendFeedback(m.id, "down")} className="hover:text-red-500" title="Needs improvement">
                              <ThumbsDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    {isLastAssistant && !streaming && m.content && !m.id.startsWith("a-") && (
                      <div className="flex flex-wrap gap-2 pl-11">
                        {followUps.map((fq) => (
                          <button
                            key={fq}
                            type="button"
                            onClick={() => void sendMessage(fq)}
                            className="rounded-full border border-[#DCE6F5] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#075BCC] transition hover:border-[#075BCC] hover:bg-[#EFF7FF]"
                          >
                            {fq}
                          </button>
                        ))}
                      </div>
                    )}
                    </div>
                    );
                  })
                )}

                {(activeTool || activityStatus) && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF7FF] px-3 py-1.5 text-xs font-semibold text-[#075BCC]">
                    {activeTool && <Wrench className="h-3.5 w-3.5 animate-spin" />}
                    {activityStatus || `Using ${activeTool}...`}
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* Floating Executive Composer */}
            <div className="border-t border-[#F0F1F6] bg-white px-4 py-4 sm:px-6">
              <div className="mx-auto max-w-3xl space-y-2">
                {attachment && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#275DF5]/25 bg-[#EEF4FF] px-3 py-1 text-xs font-semibold text-[#275DF5]">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{attachment.file_name}</span>
                    <button type="button" onClick={() => setAttachment(null)} className="hover:text-red-500">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage();
                  }}
                  className="flex items-end gap-2 rounded-3xl border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2.5 shadow-[0_8px_24px_rgba(18,18,36,0.06)] transition focus-within:border-[#275DF5] focus-within:bg-white focus-within:shadow-[0_12px_30px_rgba(39,93,245,0.12)]"
                >
                  <label
                    title="Attach PDF, DOCX, PPTX, TXT, CSV, JSON, MD"
                    className="cursor-pointer rounded-full p-2 text-[#717B9E] transition hover:bg-[#E7E7F1]/60 hover:text-[#275DF5]"
                  >
                    <Paperclip className="h-4 w-4" />
                    <input
                      type="file"
                      accept=".pdf,.docx,.pptx,.txt,.md,.csv,.json,.html"
                      className="hidden"
                      disabled={extractingFile}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <textarea
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage();
                      }
                    }}
                    placeholder="Ask MHAstry AI anything…"
                    className="max-h-40 flex-1 resize-none bg-transparent py-2 text-sm leading-relaxed text-[#121224] placeholder:text-[#717B9E] outline-none"
                  />
                  {streaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      title="Stop generating"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#121224] text-white transition hover:bg-red-600"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#275DF5] text-white shadow-xs transition hover:bg-[#1E4AD4] disabled:opacity-40"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                </form>
                <p className="text-center text-[10px] text-[#717B9E]">
                  MHAstry AI grounds responses in your verified profile and live platform records. Please review all details carefully prior to submitting applications.
                </p>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function UnifiedAiPage({ routeTab = "chat" }: { routeTab?: AiRouteTab }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12">
          <div className="h-[560px] animate-pulse rounded-3xl bg-white" />
        </div>
      }
    >
      <MastryAiInner routeTab={routeTab} />
    </Suspense>
  );
}
