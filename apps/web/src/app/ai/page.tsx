"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Compass,
  Copy,
  FileText,
  GraduationCap,
  Mail,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { AiMarkdown } from "@/components/AiMarkdown";
import {
  AiWorkspaceTools,
  type WorkspaceToolTab,
} from "@/components/AiWorkspaceTools";
import {
  type AgentRunItem,
  type AIConversationItem,
  type AICoverLetterItem,
  type AILearningItem,
  type AIMemoryItem,
  type AIMessageItem,
  type AIPracticeTestItem,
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

const TOOL_TABS: Array<{ id: WorkspaceToolTab; label: string; icon: React.ElementType; studentOnly?: boolean }> = [
  { id: "chat", label: "Chat", icon: Sparkles },
  { id: "resumes", label: "Resumes", icon: FileText, studentOnly: true },
  { id: "cover-letters", label: "Cover Letters", icon: Mail, studentOnly: true },
  { id: "exams", label: "Exams", icon: ClipboardCheck, studentOnly: true },
  { id: "approvals", label: "Approvals", icon: CheckCircle2, studentOnly: true },
  { id: "memory", label: "Memory", icon: Brain },
  { id: "learning", label: "Learning", icon: BookOpen },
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
  const [activeTab, setActiveTab] = useState<WorkspaceToolTab>("chat");
  const [agents, setAgents] = useState<SpecialistAgentItem[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<string>(prefillAgent || "orchestrator");

  const [conversations, setConversations] = useState<AIConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessageItem[]>([]);
  const [input, setInput] = useState(prefillPrompt);
  const [streaming, setStreaming] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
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
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    try {
      const [agentRes, convList, memList, learnList, testList, jobsRes] = await Promise.all([
        apiFetch<{ agents: SpecialistAgentItem[] }>("/ai/agents").catch(() => ({ agents: [] })),
        apiFetch<AIConversationItem[]>("/ai/conversations").catch(() => []),
        apiFetch<AIMemoryItem[]>("/ai/memory").catch(() => []),
        apiFetch<AILearningItem[]>("/ai/learning").catch(() => []),
        apiFetch<AIPracticeTestItem[]>("/ai/practice-tests").catch(() => []),
        apiFetch<{ items: JobItem[] }>("/jobs?limit=30", { skipAuth: true }).catch(() => ({ items: [] })),
      ]);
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
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamUnifiedAiChat(
        { message: promptText, conversation_id: activeConvId, agent_id: activeAgentId },
        (ev) => {
          if (ev.type === "message_start" && ev.conversation_id) {
            setActiveConvId(ev.conversation_id);
          } else if (ev.type === "tool_started" && ev.tool) {
            setActiveTool(ev.tool);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAiId
                  ? { ...m, tools_used: Array.from(new Set([...(m.tools_used || []), ev.tool!])) }
                  : m
              )
            );
          } else if (ev.type === "text_delta" && ev.delta) {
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
          } else if (ev.type === "error") {
            setError(ev.error || "MAstry AI encountered an error.");
            setActiveTool(null);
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
        setMessages((prev) => prev.filter((m) => m.id !== tempAiId || m.content.trim().length > 0));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
      setActiveTool(null);
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  async function regenerateLastResponse() {
    if (streaming) return;
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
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

  const visibleTools = TOOL_TABS.filter((t) => !(t.studentOnly && isRecruiter));

  return (
    <div className="relative flex h-[calc(100vh-72px)] overflow-hidden bg-[#F8FAFE]">
      {/* Mobile backdrop for sidebar drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-[#061A48]/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      {/* ChatGPT-style Collapsible Left Sidebar in MAstry Navy */}
      {sidebarOpen && (
        <aside className="fixed inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-[#DCE6F5] bg-[#061A48] text-white md:static md:z-auto">
          <div className="flex items-center justify-between border-b border-white/10 p-3.5">
            <button
              type="button"
              onClick={() => startNewChat()}
              className="mastry-ribbon-gradient flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <MessageSquarePlus className="h-4 w-4" />
              New Chat
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              title="Close sidebar"
              className="ml-2 rounded-lg p-2 text-blue-200 hover:bg-white/10"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
            {/* Specialist Agents Selector */}
            <div className="space-y-3">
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
                        onClick={() => startNewChat(ag.id)}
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

            {/* Recent Conversations */}
            <div className="space-y-1 border-t border-white/10 pt-3">
              <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-blue-300/80">
                Recent Chats
              </p>
              {conversations.length === 0 ? (
                <p className="px-2 py-1 text-[11px] text-blue-200/60">No chats yet.</p>
              ) : (
                conversations.slice(0, 18).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => void openConversation(c.id)}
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
                ))
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Main ChatGPT-style Center Pane */}
      <main className="flex flex-1 flex-col overflow-hidden">
        {/* Top Bar with Active Specialist Badge & Workspace Tool Tabs */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE6F5] bg-white px-4 py-2.5">
          <div className="flex items-center gap-2.5">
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
            <div className="mastry-ribbon-gradient flex h-8 w-8 items-center justify-center rounded-xl text-white">
              <AgentGlyph id={activeAgent.id} className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-[#061A48]">{activeAgent.name}</h1>
              <p className="hidden text-[11px] text-[#5A6B8C] sm:block">{activeAgent.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {visibleTools.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#EFF7FF] text-[#075BCC]"
                      : "text-[#495A7A] hover:bg-slate-100 hover:text-[#061A48]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </header>

        {(error || notice) && (
          <div className={`mx-4 mt-2 flex items-center justify-between rounded-xl px-4 py-2 text-xs font-semibold ${
            error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
          }`}>
            <span>{error || notice}</span>
            <button type="button" onClick={() => { setError(""); setNotice(""); }}>
              <X className="h-3.5 w-3.5" />
            </button>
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
                      <AgentGlyph id={activeAgent.id} className="h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-extrabold text-[#061A48]">
                        {activeAgent.name}
                      </h2>
                      <p className="mx-auto mt-1 max-w-lg text-sm text-[#5A6B8C]">
                        {activeAgent.description}
                      </p>
                    </div>
                    <div className="grid gap-3 text-left sm:grid-cols-2">
                      {activeAgent.quick_prompts.map((qp) => (
                        <button
                          key={qp}
                          type="button"
                          onClick={() => void sendMessage(qp)}
                          className="rounded-2xl border border-[#DCE6F5] bg-white p-4 text-xs font-semibold text-[#061A48] transition hover:border-[#075BCC] hover:bg-[#EFF7FF]"
                        >
                          {qp}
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
                    <div key={m.id} className="space-y-2">
                    <div
                      className={`flex ${m.role === "user" ? "justify-end" : "justify-start gap-3"}`}
                    >
                      {m.role === "assistant" && (
                        <div className="mastry-ribbon-gradient flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[85%] ${
                          m.role === "user"
                            ? "bg-[#061A48] text-white"
                            : "border border-[#DCE6F5] bg-white text-[#111F3F] shadow-xs"
                        }`}
                      >
                        {m.role === "assistant" ? (
                          m.content ? (
                            <AiMarkdown content={m.content} />
                          ) : (
                            <span className="text-xs text-[#5A6B8C]">{streaming ? "Thinking..." : ""}</span>
                          )
                        ) : (
                          <div className="whitespace-pre-wrap">{m.content}</div>
                        )}
                        {m.tools_used && m.tools_used.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#EEF3FB] pt-2">
                            {m.tools_used.map((tn) => (
                              <span
                                key={tn}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
                              >
                                <Wrench className="h-2.5 w-2.5" />
                                Live tool: {tn}
                              </span>
                            ))}
                          </div>
                        )}
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#EEF3FB] pt-2">
                            {m.sources.map((s, idx) => (
                              <span
                                key={idx}
                                title={`${s.category}${s.version ? ` v${s.version}` : ""}${typeof s.similarity === "number" ? ` · relevance ${Math.round(s.similarity * 100)}%` : ""}`}
                                className="rounded-md bg-[#EFF7FF] px-2 py-0.5 text-[10px] font-bold text-[#075BCC]"
                              >
                                Source: {s.title}
                              </span>
                            ))}
                          </div>
                        )}
                        {m.role === "assistant" && m.content && !m.id.startsWith("a-") && (
                          <div className="mt-2 flex items-center gap-2.5 border-t border-[#EEF3FB] pt-2 text-[#5A6B8C]">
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
                            </button>
                            {isLastAssistant && !streaming && (
                              <button
                                type="button"
                                onClick={() => void regenerateLastResponse()}
                                className="inline-flex items-center gap-1 text-[11px] hover:text-[#075BCC]"
                                title="Regenerate response"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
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
                            className="rounded-full border border-[#DCE6F5] bg-white px-3 py-1 text-[11px] font-semibold text-[#075BCC] transition hover:border-[#075BCC] hover:bg-[#EFF7FF]"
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

                {activeTool && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF7FF] px-3 py-1 text-xs font-bold text-[#075BCC]">
                    <Wrench className="h-3.5 w-3.5 animate-spin" />
                    Using live tool: {activeTool}
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* Bottom ChatGPT-style Composer */}
            <div className="border-t border-[#DCE6F5] bg-white px-4 py-3">
              <div className="mx-auto max-w-3xl space-y-2">
                {attachment && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{attachment.file_name}</span>
                    <button type="button" onClick={() => setAttachment(null)}>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage();
                  }}
                  className="flex items-end gap-2 rounded-3xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 shadow-xs focus-within:border-[#075BCC]"
                >
                  <label
                    title="Attach PDF, DOCX, PPTX, TXT, CSV, JSON, MD"
                    className="cursor-pointer rounded-xl p-2 text-[#5A6B8C] hover:bg-white hover:text-[#075BCC]"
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
                    placeholder={`Message ${activeAgent.name}...`}
                    className="max-h-36 flex-1 resize-none bg-transparent py-2 text-sm text-[#061A48] outline-none"
                  />
                  {streaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      title="Stop generating"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#061A48] text-white hover:bg-red-600"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      className="mastry-ribbon-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white disabled:opacity-40"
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
