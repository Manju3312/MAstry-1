"use client";

import { useCallback, useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch, ApiError } from "@/lib/api";

interface KnowledgeDoc {
  id: string;
  title: string;
  category: string;
  version: number;
  status: string;
  source: string | null;
  content_preview: string;
  content_length: number;
  filename: string | null;
  chunk_count: number;
  processing_status: string;
  processing_error: string | null;
  processed_at: string | null;
  updated_at: string | null;
}

interface Analytics {
  conversations_total: number;
  assistant_messages_total: number;
  active_users_30d: number;
  messages_30d: number;
  tokens_30d: number;
  errors_30d: number;
  avg_latency_ms_30d: number;
  feedback_total: number;
  feedback_positive: number;
  feedback_negative: number;
}

const CATEGORIES = ["product", "student", "recruiter", "company", "institution", "jobs", "assessment", "interview", "policies", "admin"];

export default function AIKnowledgePage() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("product");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [testQ, setTestQ] = useState("");
  const [testResult, setTestResult] = useState<{ sources: { title: string }[]; preview: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, a] = await Promise.all([
        apiFetch<KnowledgeDoc[]>("/admin/ai/knowledge"),
        apiFetch<Analytics>("/admin/ai/analytics").catch(() => null),
      ]);
      setDocs(d);
      setAnalytics(a);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load knowledge base.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!file && content.trim().length < 20) {
      setError("Add knowledge content (min 20 chars) or choose a supported file.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("category", category);
      fd.append("content", content);
      if (file) fd.append("file", file);
      await apiFetch("/admin/ai/knowledge", { method: "POST", body: fd });
      setNotice("Document created as draft and queued for indexing. Publish it to make it available to the assistant.");
      setShowForm(false);
      setTitle("");
      setContent("");
      setFile(null);
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create document.");
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: string) {
    setError("");
    try {
      await apiFetch(`/admin/ai/knowledge/${id}/${action}`, { method: "POST" });
      void load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Action failed.");
    }
  }

  async function archive(id: string) {
    setError("");
    try {
      await apiFetch(`/admin/ai/knowledge/${id}`, { method: "DELETE" });
      void load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not archive document.");
    }
  }

  async function runTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testQ.trim()) return;
    try {
      const res = await apiFetch<{ sources: { title: string }[]; preview: string }>("/admin/ai/knowledge/test", {
        method: "POST",
        body: JSON.stringify({ question: testQ }),
      });
      setTestResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Test failed.");
    }
  }

  const filtered = docs.filter((d) => !filter || d.status === filter || d.category === filter);

  return (
    <WorkspaceShell area="admin" title="AI Knowledge Centre" subtitle="Manage the product knowledge the MAstry assistant uses, and monitor AI usage.">
      {error && <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{error}</div>}
      {notice && <div className="mb-4 rounded-xl bg-[#EFF8FF] p-3 text-sm text-[#071B4B]">{notice}</div>}

      {analytics && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Conversations", analytics.conversations_total],
            ["AI messages (30d)", analytics.messages_30d],
            ["Active users (30d)", analytics.active_users_30d],
            ["Tokens (30d)", analytics.tokens_30d],
            ["Errors (30d)", analytics.errors_30d],
            ["Avg latency", `${analytics.avg_latency_ms_30d}ms`],
            ["Feedback 👍", analytics.feedback_positive],
            ["Feedback 👎", analytics.feedback_negative],
          ].map(([label, val]) => (
            <Card key={label as string} className="!p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--mastry-muted)]">{label}</div>
              <div className="mt-1 text-lg font-extrabold">{val}</div>
            </Card>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-xs">
          <option value="">All documents</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button onClick={() => setShowForm((v) => !v)} className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
          {showForm ? "Cancel" : "+ Add knowledge"}
        </button>
      </div>

      {showForm && (
        <Card className="mb-5">
          <form onSubmit={(e) => void createDoc(e)} className="space-y-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title" required className="w-full rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-sm">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Paste knowledge content (Markdown/text). Optional when uploading a file." rows={8} className="w-full rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-sm" />
            <input
              type="file"
              accept=".txt,.md,.markdown,.csv,.json,.pdf,.docx,.html,.htm"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-xs"
            />
            <p className="text-[11px] text-[var(--mastry-muted)]">Supported files: TXT, MD, CSV, JSON, PDF, DOCX, HTML — max 5 MB.</p>
            <button disabled={busy || (!file && content.trim().length < 20)} className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              {busy ? "Saving…" : "Create draft"}
            </button>
          </form>
        </Card>
      )}

      {loading ? (
        <LoadingBlock label="Loading knowledge base..." />
      ) : (
        <div className="space-y-3">
          {filtered.map((d) => (
            <Card key={d.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold">{d.title}</h3>
                    <StatusBadge status={d.status} />
                    <span className="rounded-full bg-[var(--mastry-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--mastry-muted)]">v{d.version} · {d.category}</span>
                    <span className="rounded-full bg-[var(--mastry-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--mastry-muted)]">{d.processing_status} · {d.chunk_count} chunks</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--mastry-muted)]">{d.content_preview}</p>
                  <p className="mt-1 text-[10px] text-[var(--mastry-muted)]">
                    {d.filename || d.source || "inline content"} · {d.content_length} chars{d.updated_at ? ` · updated ${new Date(d.updated_at).toLocaleDateString()}` : ""}
                  </p>
                  {d.processing_error && <p className="mt-1 text-[10px] text-[#D34E5B]">{d.processing_error}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.status !== "published" && <button onClick={() => void act(d.id, "publish")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white">Publish</button>}
                  {d.status === "published" && <button onClick={() => void act(d.id, "unpublish")} className="rounded-lg border border-[var(--mastry-border)] px-3 py-1.5 text-[11px] font-semibold">Unpublish</button>}
                  <button onClick={() => void act(d.id, "reindex")} className="rounded-lg border border-[var(--mastry-border)] px-3 py-1.5 text-[11px] font-semibold">Reindex</button>
                  {d.status !== "archived" && <button onClick={() => void archive(d.id)} className="rounded-lg border border-[#D34E5B]/40 px-3 py-1.5 text-[11px] font-semibold text-[#D34E5B]">Archive</button>}
                </div>
              </div>
            </Card>
          ))}
          {filtered.length === 0 && <Card><p className="text-sm text-[var(--mastry-muted)]">No knowledge documents yet. Add product documentation so the assistant can answer platform questions accurately.</p></Card>}
        </div>
      )}

      <Card className="mt-6">
        <h3 className="font-bold">Test retrieval</h3>
        <p className="mt-1 text-xs text-[var(--mastry-muted)]">See which published documents the assistant would use for a question.</p>
        <form onSubmit={(e) => void runTest(e)} className="mt-3 flex gap-2">
          <input value={testQ} onChange={(e) => setTestQ(e.target.value)} placeholder="e.g. How do I verify my email?" className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-sm" />
          <button className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">Test</button>
        </form>
        {testResult && (
          <div className="mt-3 rounded-xl bg-[var(--mastry-bg)] p-3 text-xs">
            <div className="font-semibold">Matched sources: {testResult.sources.length ? testResult.sources.map((s) => s.title).join(", ") : "none"}</div>
            {testResult.preview && <pre className="mt-2 whitespace-pre-wrap text-[var(--mastry-muted)]">{testResult.preview}</pre>}
          </div>
        )}
      </Card>
    </WorkspaceShell>
  );
}
