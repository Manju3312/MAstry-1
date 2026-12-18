"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Copy, Check, Plus, Send, Square, RotateCcw, ThumbsDown, ThumbsUp, Trash2, Wrench, X } from "lucide-react";
import { WorkspaceShell, type WorkspaceArea } from "@/components/WorkspaceShell";
import { Card, MastryBotMascot } from "@/components/ui/Primitives";
import { apiFetch, ApiError, API_BASE, getToken } from "@/lib/api";

interface Source {
  title: string;
  category: string;
  document_id: string;
  version?: number;
  page?: number | null;
  section?: string | null;
  similarity?: number;
}

interface ChatMessage {
  id?: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  sources?: Source[];
  model?: string | null;
  created_at?: string | null;
}

interface Conversation {
  id: string;
  title: string;
  updated_at: string | null;
}

interface AssistantChatProps {
  area: WorkspaceArea;
  title: string;
  subtitle: string;
  /** Specialized assistant context key (validated server-side). */
  context?: string;
  suggestions?: string[];
  emptyHint?: string;
}

const DEFAULT_SUGGESTIONS = [
  "How do I improve my resume for software jobs?",
  "What jobs are currently published on MAstry?",
  "How does the interview preparation feature work?",
  "How do I apply for a job on MAstry?",
];

const TOOL_LABELS: Record<string, string> = {
  search_jobs: "Searching jobs",
  get_job_details: "Fetching job details",
  get_my_applications: "Checking your applications",
  get_my_profile: "Reading your profile",
  get_my_saved_jobs: "Loading saved jobs",
  get_my_interviews: "Checking interviews",
  get_recruiter_pipeline: "Analyzing your pipeline",
  get_my_org_jobs: "Loading organization jobs",
  get_recent_applicants: "Reviewing recent applicants",
  get_platform_stats: "Gathering platform stats",
};

export function AssistantChat({
  area,
  title,
  subtitle,
  context,
  suggestions = DEFAULT_SUGGESTIONS,
  emptyHint = "I can help with resumes, job search, interview prep, application tracking and platform questions.",
}: AssistantChatProps) {
  const convScope = context ?? "general";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, string>>({});
  const [streaming, setStreaming] = useState(false);
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [scope, setScope] = useState(convScope);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    try {
      const rows = await apiFetch<Conversation[]>("/ai/conversations");
      setConversations(rows);
    } catch {
      /* silent */
    }
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    try {
      const conv = await apiFetch<{ id: string; messages: ChatMessage[] }>(`/ai/conversations/${id}`);
      setActiveId(conv.id);
      setMessages(conv.messages.filter((m) => m.role === "user" || m.role === "assistant"));
    } catch {
      setError("Could not load conversation.");
    }
  }, []);

  // Reset the visible thread when the assistant context changes.
  if (scope !== convScope) {
    setScope(convScope);
    setActiveId(null);
    setMessages([]);
    setError("");
  }

  useEffect(() => {
    void loadConversations();
  }, [convScope, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, toolStatus]);

  function stopGeneration() {
    abortRef.current?.abort();
  }

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    setError("");
    setInput("");
    setBusy(true);
    setToolStatus(null);
    const optimistic: ChatMessage = { role: "user", content };
    setMessages((m) => [...m, optimistic]);

    const controller = new AbortController();
    abortRef.current = controller;

    let placeholderAdded = false;
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/api/v1/ai/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({ message: content, conversation_id: activeId, assistant_context: context ?? null }),
      });
      if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);

      const placeholder: ChatMessage = { role: "assistant", content: "", sources: [] };
      setMessages((m) => [...m, placeholder]);
      placeholderAdded = true;
      setStreaming(true);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let acc = "";
      let finalResult: { conversation_id: string; message: ChatMessage } | null = null;
      let streamError: string | null = null;
      let aborted = false;

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const frames = buf.split("\n\n");
          buf = frames.pop() ?? "";
          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data:"));
            if (!line) continue;
            try {
              const ev = JSON.parse(line.slice(5).trim());
              // Typed SSE contract; tolerate legacy {delta}/{done}/{error} frames too.
              const type = ev.type ?? (ev.delta ? "text_delta" : ev.done ? "message_complete" : ev.error ? "error" : null);
              if (type === "text_delta" || ev.delta) {
                const d = ev.delta ?? "";
                acc += d;
                setMessages((m) => {
                  const copy = [...m];
                  copy[copy.length - 1] = { ...copy[copy.length - 1], content: acc };
                  return copy;
                });
              } else if (type === "tool_started") {
                setToolStatus(TOOL_LABELS[ev.tool] ?? "Working with live data");
              } else if (type === "tool_result") {
                setToolStatus(null);
              } else if (type === "source") {
                setMessages((m) => {
                  const copy = [...m];
                  copy[copy.length - 1] = { ...copy[copy.length - 1], sources: ev.sources ?? [] };
                  return copy;
                });
              } else if (type === "message_complete" || ev.done) {
                finalResult = ev.result ?? { conversation_id: ev.result?.conversation_id, message: ev.result?.message };
              } else if (type === "error" || ev.error) {
                streamError = ev.error ?? "stream error";
              }
            } catch {
              /* ignore malformed frame */
            }
          }
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") aborted = true;
        else throw e;
      } finally {
        setStreaming(false);
        setToolStatus(null);
      }

      if (aborted) {
        // User stopped generation: drop the partial assistant bubble, keep their message.
        setMessages((m) => m.slice(0, -1));
        setInput(content);
        return;
      }

      if (finalResult?.message) {
        setActiveId(finalResult.conversation_id);
        setMessages((m) => {
          const copy = [...m];
          if (placeholderAdded) copy[copy.length - 1] = finalResult.message;
          else copy.push(finalResult.message);
          return copy;
        });
        void loadConversations();
      } else if (streamError) {
        throw new Error(streamError);
      } else {
        throw new Error("stream ended without result");
      }
    } catch (e) {
      if ((e as Error).name === "AbortError" || abortRef.current?.signal.aborted) {
        setMessages((m) => (placeholderAdded ? m.slice(0, -1) : m));
        setInput(content);
        return;
      }
      setStreaming(false);
      setToolStatus(null);
      // fallback to non-streaming endpoint
      try {
        const res = await apiFetch<{ conversation_id: string; message: ChatMessage }>("/ai/chat", {
          method: "POST",
          body: JSON.stringify({ message: content, conversation_id: activeId, assistant_context: context ?? null }),
        });
        setActiveId(res.conversation_id);
        setMessages((m) => {
          const withoutPlaceholder = placeholderAdded ? m.slice(0, -1) : m;
          return [...withoutPlaceholder, res.message];
        });
        void loadConversations();
      } catch (e2) {
        setError(e2 instanceof ApiError ? e2.message : "The assistant is unavailable right now. Please try again.");
        setMessages((m) => {
          const withoutPlaceholder = placeholderAdded ? m.slice(0, -1) : m;
          return withoutPlaceholder.slice(0, -1);
        });
        setInput(content);
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  async function retryLast() {
    // Find last user message and resend it
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser || busy) return;
    setMessages((m) => {
      const idx = m.map((x) => x.role).lastIndexOf("user");
      return idx >= 0 ? m.slice(0, idx + 1) : m;
    });
    await send(lastUser.content);
  }

  async function newChat() {
    setActiveId(null);
    setMessages([]);
    setError("");
  }

  async function removeConversation(id: string) {
    try {
      await apiFetch(`/ai/conversations/${id}`, { method: "DELETE" });
      setConversations((c) => c.filter((x) => x.id !== id));
      if (activeId === id) await newChat();
    } catch {
      setError("Could not delete conversation.");
    }
  }

  async function giveFeedback(messageId: string | undefined, rating: "up" | "down") {
    if (!messageId || feedbackGiven[messageId]) return;
    try {
      await apiFetch(`/ai/feedback?message_id=${encodeURIComponent(messageId)}`, {
        method: "POST",
        body: JSON.stringify({ rating }),
      });
      setFeedbackGiven((f) => ({ ...f, [messageId]: rating }));
    } catch {
      /* silent */
    }
  }

  function copyMessage(m: ChatMessage) {
    void navigator.clipboard?.writeText(m.content).catch(() => undefined);
    if (m.id) {
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  }

  return (
    <WorkspaceShell area={area} title={title} subtitle={subtitle}>
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        {/* Conversation sidebar */}
        <Card className="h-fit">
          <button
            onClick={() => void newChat()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#075BCC] px-3 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
          >
            <Plus size={14} /> New chat
          </button>
          <div className="mt-3 max-h-[60vh] space-y-1 overflow-y-auto">
            {conversations.length === 0 && (
              <p className="px-2 py-3 text-xs text-[var(--mastry-muted)]">No conversations yet.</p>
            )}
            {conversations.map((c) => (
              <div
                key={c.id}
                className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs ${activeId === c.id ? "bg-[#EFF8FF] font-semibold text-[#075BCC]" : "hover:bg-[var(--mastry-bg)]"}`}
              >
                <button onClick={() => void loadConversation(c.id)} className="flex-1 truncate text-left">
                  {c.title}
                </button>
                <button
                  onClick={() => void removeConversation(c.id)}
                  className="hidden text-[var(--mastry-muted)] hover:text-[#D34E5B] group-hover:block"
                  aria-label="Delete conversation"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </Card>

        {/* Chat panel */}
        <Card className="flex min-h-[65vh] flex-col">
          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <MastryBotMascot size={72} />
              <h2 className="mt-4 text-lg font-bold">How can I help you today?</h2>
              <p className="mt-1 max-w-md text-sm text-[var(--mastry-muted)]">{emptyHint}</p>
              <div className="mt-5 flex max-w-lg flex-wrap justify-center gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => void send(s)}
                    className="rounded-full border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-medium hover:border-[#075BCC] hover:text-[#075BCC]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 space-y-4 overflow-y-auto py-2">
              {messages.map((m, i) => (
                <div key={m.id ?? i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-[#075BCC] text-white" : "bg-[var(--mastry-bg)]"}`}>
                    <div className="whitespace-pre-wrap">{m.content}</div>
                    {m.role === "assistant" && (m.sources?.length ?? 0) > 0 && (
                      <div className="mt-2 border-t border-[var(--mastry-border)] pt-2 text-[11px] text-[var(--mastry-muted)]">
                        <span className="font-semibold">Sources: </span>
                        {m.sources!.map((s, si) => (
                          <span key={si} className="mr-2 inline-block rounded-full bg-white px-2 py-0.5 ring-1 ring-[var(--mastry-border)]">
                            {s.title}
                            {s.page ? ` · p.${s.page}` : s.section ? ` · ${s.section}` : ""}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.role === "assistant" && m.id && (
                      <div className="mt-1.5 flex items-center gap-2 text-[var(--mastry-muted)]">
                        <button onClick={() => copyMessage(m)} className="hover:text-[#075BCC]" aria-label="Copy response">
                          {copiedId === m.id ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                        <button onClick={() => void giveFeedback(m.id, "up")} className={feedbackGiven[m.id!] === "up" ? "text-emerald-600" : "hover:text-emerald-600"} aria-label="Helpful">
                          <ThumbsUp size={13} />
                        </button>
                        <button onClick={() => void giveFeedback(m.id, "down")} className={feedbackGiven[m.id!] === "down" ? "text-[#D34E5B]" : "hover:text-[#D34E5B]"} aria-label="Not helpful">
                          <ThumbsDown size={13} />
                        </button>
                        {m.model && <span className="ml-auto text-[10px]">{m.model}</span>}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {(busy || streaming) && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-2 rounded-2xl bg-[var(--mastry-bg)] px-4 py-3 text-sm text-[var(--mastry-muted)]">
                    {toolStatus ? (
                      <>
                        <Wrench size={15} className="animate-pulse text-[#075BCC]" /> {toolStatus}…
                      </>
                    ) : (
                      <>
                        <Bot size={16} className="animate-pulse" /> Thinking…
                      </>
                    )}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}

          {error && (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
              <span>{error}</span>
              <button onClick={() => setError("")} aria-label="Dismiss"><X size={14} /></button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="flex gap-2 border-t border-[var(--mastry-border)] pt-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask MAstry Assistant…"
              maxLength={4000}
              className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2.5 text-sm outline-none focus:border-[#075BCC]"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="flex items-center gap-2 rounded-xl bg-[#D34E5B] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
                aria-label="Stop generation"
              >
                <Square size={14} /> Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="flex items-center gap-2 rounded-xl bg-[#075BCC] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#071B4B] disabled:opacity-50"
              >
                <Send size={15} /> Send
              </button>
            )}
          </form>
          {!busy && messages.length > 0 && messages[messages.length - 1]?.role === "assistant" && (
            <button
              onClick={() => void retryLast()}
              className="mt-2 flex items-center gap-1.5 self-start text-[11px] font-medium text-[var(--mastry-muted)] hover:text-[#075BCC]"
            >
              <RotateCcw size={11} /> Retry last question
            </button>
          )}
        </Card>
      </div>
    </WorkspaceShell>
  );
}
