"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Eye, FileUp, RefreshCw, Sparkles, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { AlertBanner, Card, EmptyState, FilterTabs, LoadingBlock, StatusBadge, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch, ApiError, API_BASE, getToken } from "@/lib/api";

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
  storage_path?: string | null;
  chunk_count: number;
  processing_status: string;
  processing_error: string | null;
  processed_at: string | null;
  updated_at: string | null;
}

interface ChunkItem {
  id: string;
  chunk_index: number;
  page_number: number | null;
  section: string | null;
  token_estimate: number;
  embedding_model: string | null;
  has_embedding: boolean;
  content_preview: string;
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
  knowledge_docs_total?: number;
  knowledge_docs_published?: number;
  knowledge_docs_ready?: number;
  knowledge_docs_pending?: number;
  knowledge_chunks_total?: number;
}

interface RetrievalSource {
  title: string;
  category?: string;
  version?: number;
  page?: number | null;
  section?: string | null;
  similarity?: number;
}

const CATEGORIES = [
  "product",
  "student",
  "recruiter",
  "company",
  "institution",
  "jobs",
  "assessment",
  "interview",
  "policies",
  "admin",
];

const STATUS_TABS = [
  { value: "", label: "All Statuses" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
];

export default function AIKnowledgePage() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("product");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reindexingAll, setReindexingAll] = useState(false);
  const [testQ, setTestQ] = useState("");
  const [testResult, setTestResult] = useState<{ sources: RetrievalSource[]; snippet_count?: number; preview: string } | null>(null);
  const [inspectDoc, setInspectDoc] = useState<{ doc: KnowledgeDoc; chunks: ChunkItem[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, a] = await Promise.all([
        apiFetch<KnowledgeDoc[]>("/api/v1/admin/ai/knowledge"),
        apiFetch<Analytics>("/api/v1/admin/ai/analytics").catch(() => null),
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
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("category", category);
      fd.append("content", content);
      if (file) fd.append("file", file);
      const created = await apiFetch<KnowledgeDoc & { ingest?: { chunks: number; embedded: number } }>(
        "/api/v1/admin/ai/knowledge",
        { method: "POST", body: fd }
      );
      setNotice(
        `Document indexed (${created.ingest?.chunks ?? created.chunk_count} chunks, ${created.ingest?.embedded ?? 0} pgvector embeddings). Click Publish to expose it to the AI Assistant.`
      );
      setShowForm(false);
      setTitle("");
      setContent("");
      setFile(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create document.");
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: string) {
    setError("");
    setNotice("");
    try {
      await apiFetch(`/api/v1/admin/ai/knowledge/${id}/${action}`, { method: "POST" });
      setNotice(`Document ${action} completed.`);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Action failed.");
    }
  }

  async function reindexAll(force = false) {
    setReindexingAll(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<{ processed: number; ready: number; partial: number; failed: number }>(
        `/api/v1/admin/ai/knowledge/reindex-all?force=${force}`,
        { method: "POST" }
      );
      setNotice(`Reindex complete: ${res.processed} processed (${res.ready} ready, ${res.partial} partial, ${res.failed} failed).`);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Reindex failed.");
    } finally {
      setReindexingAll(false);
    }
  }

  async function archive(id: string) {
    setError("");
    setNotice("");
    try {
      await apiFetch(`/api/v1/admin/ai/knowledge/${id}`, { method: "DELETE" });
      setNotice("Document archived.");
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not archive document.");
    }
  }

  async function viewChunks(doc: KnowledgeDoc) {
    setError("");
    try {
      const res = await apiFetch<{ chunks: ChunkItem[] }>(`/api/v1/admin/ai/knowledge/${doc.id}/chunks`);
      setInspectDoc({ doc, chunks: res.chunks });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load document chunks.");
    }
  }

  async function downloadOriginal(doc: KnowledgeDoc) {
    setError("");
    try {
      const token = getToken();
      const resp = await fetch(`${API_BASE}/api/v1/admin/ai/knowledge/${doc.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!resp.ok) throw new Error("Download failed.");
      const ct = resp.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const json = (await resp.json()) as { download_url?: string };
        if (json.download_url) {
          window.open(json.download_url, "_blank", "noopener,noreferrer");
          return;
        }
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.filename || `${doc.title}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Download failed.");
    }
  }

  async function runTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testQ.trim()) return;
    setError("");
    try {
      const res = await apiFetch<{ sources: RetrievalSource[]; snippet_count: number; preview: string }>(
        "/api/v1/admin/ai/knowledge/test",
        {
          method: "POST",
          body: JSON.stringify({ question: testQ }),
        }
      );
      setTestResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Test failed.");
    }
  }

  const filtered = docs.filter(
    (d) => (!statusFilter || d.status === statusFilter) && (!categoryFilter || d.category === categoryFilter)
  );

  return (
    <WorkspaceShell
      area="admin"
      title="AI Knowledge & RAG Pipeline"
      subtitle="Manage Supabase Storage documents, pgvector 768-dim HNSW embeddings, hybrid retrieval, and assistant telemetry."
    >
      {error && <AlertBanner tone="error" className="mb-4">{error}</AlertBanner>}
      {notice && <AlertBanner tone="success" className="mb-4">{notice}</AlertBanner>}

      {analytics && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Published Docs", `${analytics.knowledge_docs_published ?? 0} / ${analytics.knowledge_docs_total ?? 0}`],
            ["Vector Chunks", `${analytics.knowledge_chunks_total ?? 0}`],
            ["Pending Reindex", `${analytics.knowledge_docs_pending ?? 0}`],
            ["AI Messages (30d)", `${analytics.messages_30d}`],
            ["Avg Latency", `${analytics.avg_latency_ms_30d}ms`],
            ["Feedback (+ / -)", `${analytics.feedback_positive} / ${analytics.feedback_negative}`],
          ].map(([label, val]) => (
            <Card key={label} className="!p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mastry-muted)]">{label}</div>
              <div className="tabular-nums mt-1 text-lg font-extrabold text-[var(--mastry-text)]">{val}</div>
            </Card>
          ))}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FilterTabs tabs={STATUS_TABS} value={statusFilter} onChange={setStatusFilter} />
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-1.5 text-xs font-semibold text-[var(--mastry-text)]"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={reindexingAll}
            onClick={() => void reindexAll(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold text-[var(--mastry-text)] hover:border-[#0056C8] disabled:opacity-50"
          >
            <RefreshCw size={13} className={reindexingAll ? "animate-spin" : ""} /> Reindex Pending
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white hover:bg-[#031B4E]"
          >
            {showForm ? "Cancel" : "+ Add Knowledge"}
          </button>
        </div>
      </div>

      {showForm && (
        <Card className="mb-6">
          <h2 className="text-sm font-extrabold">Add Knowledge Document (Draft → Vector Index → Publish)</h2>
          <form onSubmit={(e) => void createDoc(e)} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Document title"
                required
                className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm sm:col-span-2"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm text-[var(--mastry-text)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste Markdown or plain text guidance (optional when uploading a file)..."
              rows={6}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-4 py-3 text-xs hover:border-[#0056C8]">
              <span className="flex items-center gap-2 font-medium">
                <FileUp size={15} className="text-[#0056C8]" />
                {file ? file.name : "Upload TXT, MD, CSV, JSON, PDF, DOCX, HTML (max 5 MB → private ai-knowledge bucket)"}
              </span>
              <input
                type="file"
                accept=".txt,.md,.markdown,.csv,.json,.pdf,.docx,.html,.htm"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
            <button
              type="submit"
              disabled={busy || (!file && content.trim().length < 20)}
              className="rounded-xl bg-[#0056C8] px-5 py-2 text-xs font-bold text-white hover:bg-[#031B4E] disabled:opacity-50"
            >
              {busy ? "Chunking & Embedding..." : "Create Draft & Embed"}
            </button>
          </form>
        </Card>
      )}

      {loading ? (
        <LoadingBlock label="Loading Supabase AI knowledge corpus..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No knowledge documents match this filter"
          description="Upload product documentation or policies so MAstry Assistant cites verified answers via pgvector."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((d) => (
            <Card key={d.id}>
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold">{d.title}</h3>
                    <StatusBadge status={d.status} />
                    <VerificationBadge
                      status={d.processing_status === "ready" ? "verified" : d.processing_status}
                      label={`${d.processing_status} · ${d.chunk_count} chunks`}
                    />
                    <span className="rounded-full bg-[var(--mastry-bg)] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[var(--mastry-muted)]">
                      v{d.version} · {d.category}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-[var(--mastry-muted)]">{d.content_preview}</p>
                  <p className="text-[11px] text-[var(--mastry-muted)]">
                    {d.filename || d.source || "inline content"} · {d.content_length} chars
                    {d.processed_at ? ` · indexed ${new Date(d.processed_at).toLocaleString()}` : ""}
                  </p>
                  {d.processing_error && <p className="text-xs font-semibold text-[#D34E5B]">{d.processing_error}</p>}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {d.status !== "published" && (
                    <button
                      type="button"
                      onClick={() => void act(d.id, "publish")}
                      className="rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Publish
                    </button>
                  )}
                  {d.status === "published" && (
                    <button
                      type="button"
                      onClick={() => void act(d.id, "unpublish")}
                      className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold"
                    >
                      Unpublish
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void act(d.id, "reindex")}
                    className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                  >
                    Reindex
                  </button>
                  <button
                    type="button"
                    onClick={() => void viewChunks(d)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                  >
                    <Eye size={12} /> Chunks
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadOriginal(d)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                  >
                    <Download size={12} /> Source
                  </button>
                  {d.status !== "archived" && (
                    <button
                      type="button"
                      onClick={() => void archive(d.id)}
                      className="rounded-xl border border-[#D34E5B]/40 px-3 py-1.5 text-xs font-bold text-[#D34E5B]"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-[#0056C8]" />
          <h3 className="text-base font-extrabold">Test Hybrid pgvector + FTS Retrieval</h3>
        </div>
        <p className="mt-1 text-xs text-[var(--mastry-muted)]">
          Dry-run semantic cosine search &amp; full-text fallback over published chunks in Supabase.
        </p>
        <form onSubmit={(e) => void runTest(e)} className="mt-3 flex flex-wrap gap-2">
          <input
            value={testQ}
            onChange={(e) => setTestQ(e.target.value)}
            placeholder="e.g. How do students build resumes and apply on MAstry?"
            className="min-w-[240px] flex-1 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white hover:bg-[#031B4E]">
            Test Retrieval
          </button>
        </form>
        {testResult && (
          <div className="mt-4 space-y-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3.5 text-xs">
            <div className="flex flex-wrap gap-1.5">
              <span className="font-bold">Matched Sources:</span>
              {testResult.sources.length === 0 ? (
                <span className="text-[var(--mastry-muted)]">None</span>
              ) : (
                testResult.sources.map((s, idx) => (
                  <span key={`${s.title}-${idx}`} className="rounded-full bg-[#EBF2FF] px-2.5 py-0.5 font-bold text-[#0056C8]">
                    {s.title} {typeof s.similarity === "number" ? `(${s.similarity})` : ""}
                  </span>
                ))
              )}
            </div>
            {testResult.preview && <pre className="whitespace-pre-wrap text-[var(--mastry-muted)]">{testResult.preview}</pre>}
          </div>
        )}
      </Card>

      {inspectDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071B4B]/45 p-4 backdrop-blur-[1px]">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">{inspectDoc.doc.title} — Stored Chunks</h3>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {inspectDoc.chunks.length} chunk(s) · Status: {inspectDoc.doc.processing_status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                aria-label="Close chunks modal"
                className="rounded-lg border border-[var(--mastry-border)] p-1.5 text-[var(--mastry-muted)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {inspectDoc.chunks.length === 0 ? (
                <p className="text-xs text-[var(--mastry-muted)]">No chunks stored yet. Click Reindex to extract and embed.</p>
              ) : (
                inspectDoc.chunks.map((c) => (
                  <div key={c.id} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        Chunk #{c.chunk_index}
                        {c.page_number ? ` · p.${c.page_number}` : ""}
                        {c.section ? ` · ${c.section}` : ""}
                      </span>
                      <VerificationBadge
                        status={c.has_embedding ? "verified" : "pending"}
                        label={c.has_embedding ? `pgvector (${c.embedding_model || "768d"})` : "keyword-only"}
                      />
                    </div>
                    <p className="mt-1.5 text-[var(--mastry-muted)]">{c.content_preview}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
