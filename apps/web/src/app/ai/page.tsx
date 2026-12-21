"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Compass,
  Copy,
  FileText,
  GraduationCap,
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
  Target,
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

function AgentGlyph({ id, className }: { id: string; className?: string }) {
  switch (id) {
    case "tutor":
    case "exam-prep":
      return <GraduationCap className={className} />;
    case "coding":
    case "project-builder":
      return <Code2 className={className} />;
    case "resume-optimizer":
    case "cover-letter":
      return <FileText className={className} />;
    case "job-discovery":
    case "job-matching":
    case "application-agent":
      return <Target className={className} />;
    case "communication":
      return <Mail className={className} />;
    case "career-research":
      return <Compass className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

const WELCOME_SUGGESTIONS = [
  { id: "jobs", label: "Find suitable jobs", prompt: "Find suitable jobs for me based on my profile and skills" },
  { id: "resume", label: "Build or improve my resume", prompt: "Help me build or improve my resume to be more ATS-friendly" },
  { id: "learn", label: "Learn a new subject", prompt: "Teach me a new subject step by step" },
  { id: "exams", label: "Prepare for examinations", prompt: "Help me prepare for my upcoming examinations" },
  { id: "code", label: "Write and debug code", prompt: "Help me write and debug code" },
  { id: "project", label: "Build a software project", prompt: "Guide me through building a software project" },
  { id: "interview", label: "Prepare for interviews", prompt: "Help me prepare for job interviews" },
  { id: "profile", label: "Analyze my career profile", prompt: "Analyze my career profile and suggest improvements" },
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
    "Check my MAstry profile or open jobs related to this",
  ],
};

function MastryAiInner() {
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const prefillPrompt = searchParams.get("prompt") || "";
  const prefillAgent = searchParams.get("agent") || "orchestrator";
  const prefillJobId = searchParams.get("jobId") || "";

  const isRecruiter = isRecruiterAccount(user);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [assistantsExpanded, setAssistantsExpanded] = useState(false);
  const [workspaceExpanded, setWorkspaceExpanded] = useState(false);
  const [conversationSearch, setConversationSearch] = useState("");
  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"chat" | "resumes" | "cover-letters" | "exams" | "approvals" | "memory" | "learning">("chat");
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
    async function init() {
      try {
        const [agentRes, convList, memList, learnList, testList, jobsRes] = await Promise.all([
          apiFetch<{ agents: SpecialistAgentItem[] }>("/ai/agents").catch(() => ({ agents: [] })),
          apiFetch<AIConversationItem[]>("/ai/conversations").catch(() => []),
          apiFetch<AIMemoryItem[]>("/ai/memory").catch(() => []),
          apiFetch<AILearningItem[]>("/ai/learning").catch(() => []),
          apiFetch<AIPracticeTestItem[]>("/ai/practice-tests").catch(() => []),
          apiFetch<{ items: JobItem[] }>("/jobs?limit=30", { skipAuth: true }).catch(() => ({ items: [] })),
        ]);
        if (!active) return;
        setAgents(agentRes.agents || []);
        setConversations(convList || []);
        setMemories(memList || []);
        setLearning(learnList || []);
        setTests(testList || []);
        setJobs(jobsRes.items || []);
        if (!isRecruiter) {
          const [resList, runList, clList] = await Promise.all([
            apiFetch<ResumeItem[]>("/resumes").catch(() => []),
            apiFetch<AgentRunItem[]>("/agent/runs").catch(() => []),
            apiFetch<AICoverLetterItem[]>("/ai/cover-letters").catch(() => []),
          ]);
          if (!active) return;
          setResumes(resList || []);
          setAgentRuns(runList || []);
          setCoverLetters(clList || []);
        }
      } catch {
        // ignore transient network errors
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user, isRecruiter]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const activeAgent: SpecialistAgentItem =
    agents.find((a) => a.id === activeAgentId) ||
    agents[0] || {
      id: "orchestrator",
      name: "MAstry AI (Auto)",
      group: "Core",
      description: "Unified AI assistant routing across all career, learning, coding, and hiring specialists.",
      quick_prompts: [
        "Audit my default resume and suggest top 5 improvements",
        "Teach me Binary Search Trees step-by-step like a beginner",
        "Match my skills to open verified MAstry jobs",
        "Create a 5-question practice test on SQL joins & indexing",
      ],
    };

  function startNewChat(agentId?: string) {
    setActiveTab("chat");
    setActiveConvId(null);
    setMessages([]);
    setAttachment(null);
    setError("");
    setNotice("");
    if (agentId) setActiveAgentId(agentId);
  }

  async function openConversation(convId: string) {
    setActiveTab("chat");
    setError("");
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
    setActiveTab("chat");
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
              "search_jobs": "Searching MAstry jobs...",
              "get_job_details": "Reading job details...",
              "calculate_job_eligibility": "Comparing eligibility...",
              "get_my_profile": "Reading your profile...",
              "get_my_resumes": "Reading your resume...",
              "analyze_resume_ats": "Analyzing resume ATS score...",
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
            setError(ev.error || "MAstry AI encountered an error.");
            setLastFailedPrompt(rawText);
            setActiveTool(null);
            setActivityStatus("");
          }
        },
        controller.signal
      );
      await loadWorkspaceData();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setNotice("Response stopped.");
      } else {
        setError(err instanceof Error ? err.message : "Could not reach MAstry AI.");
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
    if (activeConvId && !msgId.startsWith("u-")) {
      await apiFetch(`/ai/conversations/${activeConvId}/messages/${msgId}/edit`, {
        method: "POST",
        body: JSON.stringify({ content: clean }),
      }).catch(() => {});
    }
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
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-10 shadow-sm space-y-4">
          <div className="mastry-ribbon-gradient mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#061A48]">MAstry AI Multi-Agent Workspace</h1>
          <p className="text-sm text-[#5A6B8C]">
            Sign in to chat with 15+ specialist agents for learning, coding, exam prep, resumes,
            cover letters, job matching, interviews, and hiring.
          </p>
          <Link
            href="/login?next=/ai"
            className="mastry-ribbon-gradient inline-block rounded-xl px-6 py-3 text-sm font-bold text-white"
          >
            Sign in to MAstry AI
          </Link>
        </div>
      </div>
    );
  }

  const groupedAgents = agents.reduce<Record<string, SpecialistAgentItem[]>>((acc, ag) => {
    (acc[ag.group] = acc[ag.group] || []).push(ag);
    return acc;
  }, {});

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
    <div className="relative flex h-[calc(100vh-72px)] overflow-hidden bg-[#F8FAFE]">
      {/* Mobile backdrop for sidebar drawer */}
      {(sidebarOpen || sidebarDrawerOpen) && (
        <div
          className="fixed inset-0 z-20 bg-[#061A48]/40 md:hidden"
          onClick={() => { setSidebarOpen(false); setSidebarDrawerOpen(false); }}
          aria-hidden="true"
        />
      )}
      {/* ChatGPT-style Collapsible Left Sidebar */}
      {(sidebarOpen || sidebarDrawerOpen) && (
        <aside className="fixed inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-[#DCE6F5] bg-[#061A48] text-white md:static md:z-auto">
          {/* Header with Logo and New Chat */}
          <div className="flex items-center justify-between border-b border-white/10 p-3.5">
            <div className="flex items-center gap-2">
              <div className="mastry-ribbon-gradient flex h-8 w-8 items-center justify-center rounded-xl text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-sm font-extrabold">MAstry AI</span>
            </div>
            <button
              type="button"
              onClick={() => { setSidebarOpen(false); setSidebarDrawerOpen(false); }}
              title="Close sidebar"
              className="rounded-lg p-2 text-blue-200 hover:bg-white/10 md:hidden"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* New Chat Button */}
          <div className="p-3">
            <button
              type="button"
              onClick={() => { startNewChat(); setSidebarDrawerOpen(false); }}
              className="mastry-ribbon-gradient flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <MessageSquarePlus className="h-4 w-4" />
              New Chat
            </button>
          </div>

          {/* Conversation Search */}
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-blue-300" />
              <input
                type="text"
                value={conversationSearch}
                onChange={(e) => setConversationSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-xl bg-white/10 pl-9 pr-3 py-2 text-xs text-white placeholder-blue-300/60 outline-none focus:bg-white/20"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
            {/* Workspace Navigation (Collapsible) */}
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setWorkspaceExpanded(!workspaceExpanded)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-200 hover:bg-white/10"
              >
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Workspace</span>
                </div>
                {workspaceExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
              {workspaceExpanded && (
                <div className="ml-5 space-y-1">
                  {!isRecruiter && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setActiveTab("resumes"); setSidebarDrawerOpen(false); }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-blue-200 hover:bg-white/10 ${activeTab === "resumes" ? "bg-white/15" : ""}`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        My Resumes
                      </button>
                      <button
                        type="button"
                        onClick={() => { setActiveTab("cover-letters"); setSidebarDrawerOpen(false); }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-blue-200 hover:bg-white/10 ${activeTab === "cover-letters" ? "bg-white/15" : ""}`}
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Cover Letters
                      </button>
                      <button
                        type="button"
                        onClick={() => { setActiveTab("exams"); setSidebarDrawerOpen(false); }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-blue-200 hover:bg-white/10 ${activeTab === "exams" ? "bg-white/15" : ""}`}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Assessments
                      </button>
                      <button
                        type="button"
                        onClick={() => { setActiveTab("approvals"); setSidebarDrawerOpen(false); }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-blue-200 hover:bg-white/10 ${activeTab === "approvals" ? "bg-white/15" : ""}`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        My Applications
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => { setActiveTab("memory"); setSidebarDrawerOpen(false); }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-blue-200 hover:bg-white/10 ${activeTab === "memory" ? "bg-white/15" : ""}`}
                  >
                    <Brain className="h-3.5 w-3.5" />
                    Memory
                  </button>
                  <button
                    type="button"
                    onClick={() => { setActiveTab("learning"); setSidebarDrawerOpen(false); }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-blue-200 hover:bg-white/10 ${activeTab === "learning" ? "bg-white/15" : ""}`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Study Plans
                  </button>
                </div>
              )}
            </div>

            {/* Recent Conversations (Grouped) */}
            <div className="space-y-2">
              {Object.entries(groupedConversations).map(([group, convs]) => {
                const filtered = convs.filter(c => c.title?.toLowerCase().includes(conversationSearch.toLowerCase()));
                if (filtered.length === 0) return null;
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-blue-300/80">
                      {group}
                    </p>
                    {filtered.slice(0, 6).map((c) => (
                    <div
                      key={c.id}
                      onClick={() => { openConversation(c.id); setSidebarDrawerOpen(false); }}
                      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                        activeConvId === c.id && activeTab === "chat"
                          ? "bg-white/15 text-white"
                          : "text-blue-100/90 hover:bg-white/10"
                      }`}
                    >
                      <span className="truncate">{c.title || "Conversation"}</span>
                      <button
                        type="button"
                        onClick={(e) => void deleteConversation(c.id, e)}
                        className="opacity-0 group-hover:opacity-100 text-blue-200 hover:text-red-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                );
              })}
              {Object.values(groupedConversations).flat().filter(c => c.title?.toLowerCase().includes(conversationSearch.toLowerCase())).length === 0 && conversationSearch && (
                <p className="px-2 py-1 text-[11px] text-blue-200/60">No conversations found.</p>
              )}
            </div>

            {/* Explore Assistants (Collapsible) */}
            <div className="space-y-1 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setAssistantsExpanded(!assistantsExpanded)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-200 hover:bg-white/10"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Explore Assistants</span>
                </div>
                {assistantsExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
              {assistantsExpanded && (
                <div className="ml-5 space-y-1">
                  {Object.entries(groupedAgents).map(([group, list]) => (
                    <div key={group} className="space-y-1">
                      <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-blue-300/80">
                        {group}
                      </p>
                      {list.map((ag) => {
                        const isActive = activeTab === "chat" && activeAgentId === ag.id;
                        return (
                          <button
                            key={ag.id}
                            type="button"
                            onClick={() => { startNewChat(ag.id); setSidebarDrawerOpen(false); }}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                              isActive
                                ? "bg-[#075BCC] text-white shadow-sm"
                                : "text-blue-100 hover:bg-white/10"
                            }`}
                          >
                            <AgentGlyph id={ag.id} className="h-3.5 w-3.5 shrink-0 text-[#079BEA]" />
                            <span className="truncate">{ag.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* User Profile Section */}
          <div className="border-t border-white/10 p-3">
            <div className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-white/10 cursor-pointer">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
                <User className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate">{user?.full_name || "User"}</p>
                <p className="text-[10px] text-blue-300 truncate">{user?.email || ""}</p>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Collapsed Sidebar (Icon-only) */}
      {!sidebarOpen && (
        <aside className="hidden md:flex flex-col w-14 shrink-0 border-r border-[#DCE6F5] bg-[#061A48] items-center py-3 gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            title="Open sidebar"
            className="rounded-lg p-2 text-blue-200 hover:bg-white/10"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => startNewChat()}
            title="New Chat"
            className="rounded-lg p-2 text-blue-200 hover:bg-white/10"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </button>
          <div className="flex-1" />
          <button
            type="button"
            title="Settings"
            className="rounded-lg p-2 text-blue-200 hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
        </aside>
      )}

      {/* Main ChatGPT-style Center Pane */}
      <main className="flex flex-1 flex-col overflow-hidden">
        {/* Compact Header */}
        <header className="flex items-center justify-between border-b border-[#DCE6F5] bg-white px-4 py-3">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Open sidebar"
                className="rounded-lg p-1.5 text-[#061A48] hover:bg-[#EFF7FF]"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <div className="mastry-ribbon-gradient flex h-8 w-8 items-center justify-center rounded-xl text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm font-extrabold text-[#061A48]">MAstry AI</h1>
                <p className="text-[11px] text-[#5A6B8C]">{activeAgent.name}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setSidebarDrawerOpen(true); }}
              className="md:hidden rounded-lg p-2 text-[#061A48] hover:bg-[#EFF7FF]"
              title="Menu"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <div className="hidden md:flex items-center gap-1">
              {usage && (
                <span
                  title={`30-day usage: ${usage.messages_30d} msgs, ${usage.tokens_30d} tokens, est. $${usage.estimated_cost_usd_30d.toFixed(4)}`}
                  className="mr-2 rounded-lg bg-[#F8FAFE] border border-[#DCE6F5] px-2 py-1 font-mono text-[10px] font-semibold text-[#5A6B8C]"
                >
                  {usage.tokens_30d.toLocaleString()} tok · ${usage.estimated_cost_usd_30d.toFixed(3)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("resumes")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === "resumes" ? "bg-[#EFF7FF] text-[#075BCC]" : "text-[#495A7A] hover:bg-slate-100"}`}
              >
                Resumes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("memory")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === "memory" ? "bg-[#EFF7FF] text-[#075BCC]" : "text-[#495A7A] hover:bg-slate-100"}`}
              >
                Memory
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("learning")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === "learning" ? "bg-[#EFF7FF] text-[#075BCC]" : "text-[#495A7A] hover:bg-slate-100"}`}
              >
                Learning
              </button>
            </div>
          </div>
        </header>

        {(error || notice) && (
          <div className={`mx-4 mt-2 flex items-center justify-between gap-2 rounded-xl px-4 py-2 text-xs font-semibold ${
            error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
          }`}>
            <span>{error || notice}</span>
            <div className="flex items-center gap-2">
              {error && lastFailedPrompt && !streaming && (
                <button
                  type="button"
                  onClick={() => void sendMessage(lastFailedPrompt)}
                  className="rounded-lg border border-red-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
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

        {/* Content: Either ChatGPT-style Stream OR Workspace Tool Panel */}
        {activeTab !== "chat" ? (
          <div className="flex-1 overflow-y-auto">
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
            <div className="flex-1 overflow-y-auto px-4 py-6">
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.length === 0 ? (
                  <div className="py-10 text-center space-y-6">
                    <div className="mastry-ribbon-gradient mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md">
                      <Sparkles className="h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-extrabold text-[#061A48]">
                        What can I help you with today?
                      </h2>
                      <p className="mx-auto mt-1 max-w-lg text-sm text-[#5A6B8C]">
                        Your personal AI assistant for learning, career growth, job opportunities and professional development.
                      </p>
                    </div>
                    <div className="grid gap-3 text-left sm:grid-cols-2 lg:grid-cols-4">
                      {WELCOME_SUGGESTIONS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void sendMessage(s.prompt)}
                          className="rounded-2xl border border-[#DCE6F5] bg-white p-4 text-xs font-semibold text-[#061A48] transition hover:border-[#075BCC] hover:bg-[#EFF7FF]"
                        >
                          {s.label}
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
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#075BCC] text-white">
                          <Sparkles className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`max-w-[min(88%,820px)] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          m.role === "user"
                            ? "bg-[#061A48] text-white"
                            : "bg-white text-[#111F3F]"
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

            {/* Floating Message Composer */}
            <div className="px-4 py-4 bg-gradient-to-t from-white via-white to-transparent">
              <div className="mx-auto max-w-3xl space-y-2">
                {attachment && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF] px-3 py-1.5 text-xs font-semibold text-[#075BCC]">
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
                  className="flex items-end gap-2 rounded-3xl border border-[#DCE6F5] bg-white px-4 py-3 shadow-lg focus-within:border-[#075BCC] focus-within:shadow-xl transition-shadow"
                >
                  <label
                    title="Attach PDF, DOCX, PPTX, TXT, CSV, JSON, MD"
                    className="cursor-pointer rounded-xl p-2 text-[#5A6B8C] hover:bg-[#F8FAFE] hover:text-[#075BCC] transition-colors"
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
                    placeholder="Message MAstry AI..."
                    className="max-h-40 flex-1 resize-none bg-transparent py-2 text-sm text-[#061A48] outline-none leading-relaxed"
                  />
                  {streaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      title="Stop generating"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#061A48] text-white hover:bg-red-600 transition-colors"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      className="mastry-ribbon-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white disabled:opacity-40 transition-opacity"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                </form>
                <p className="text-center text-[10px] text-[#5A6B8C]">
                  MAstry AI verifies facts from your real profile &amp; jobs. Always review before final application submissions.
                </p>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function UnifiedAiPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12">
          <div className="h-[560px] animate-pulse rounded-3xl bg-white" />
        </div>
      }
    >
      <MastryAiInner />
    </Suspense>
  );
}
