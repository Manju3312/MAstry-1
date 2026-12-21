# MAstry AI — Redevelopment Technical Audit

**Date:** 2026-12-20
**Repository:** `https://github.com/Manju3312/MAstry-1`
**Scope:** Complete end-to-end audit of existing MAstry AI backend, integrations, orchestration, RAG, memory, tool execution, database schema, resume engine, frontend `/ai`, and evaluation scripts.

---

## 1. Current Architecture Dependency Map

```mermaid
flowchart TD
    UI["apps/web/src/app/ai/page.tsx + AiWorkspaceTools.tsx"] --> API_AI["apps/api/app/api/v1/ai.py"]
    UI --> API_SUITE["apps/api/app/api/v1/ai_suite.py"]
    UI --> API_AGENT["apps/api/app/api/v1/agent.py"]
    UI --> API_RES["apps/api/app/api/v1/resumes.py"]
    API_AI --> ORCH["apps/api/app/services/ai_assistant.py (1,150+ lines)"]
    ORCH --> AGENTS["apps/api/app/services/ai_agents/registry.py"]
    ORCH --> KB["apps/api/app/services/ai_knowledge.py"]
    ORCH --> GEM["apps/api/app/integrations/gemini.py"]
    ORCH --> LLM["apps/api/app/integrations/llm.py"]
    API_SUITE --> LLM
    API_SUITE --> ATS["apps/api/app/services/ats.py"]
    API_RES --> ATS
    API_AGENT --> GRAPH["ai/graphs/career_agent_graph.py"]
    GRAPH --> TOOLS["ai/tools/career_tools.py"]
    TOOLS --> ATS
    TOOLS --> LLM
    KB --> GEM
    KB --> DB[("Supabase PostgreSQL + pgvector")]
    ORCH --> DB
    API_SUITE --> DB
    API_AGENT --> DB
```

---

## 2. Actual Execution Paths Verified in Code

| Capability | Actual Runtime Path | Storage Tables |
|---|---|---|
| Chat & SSE Streaming | `POST /api/v1/ai/chat` & `/chat/stream` → `ai_assistant.orchestrate_chat` / `stream_chat` → `gemini.py` | `ai_conversations`, `ai_messages`, `ai_usage_logs`, `ai_tool_execution_logs` |
| Specialist Routing | `ai_agents/registry.py::route_intent_to_agent()` (weighted regex phrases) | `ai_conversations.agent_id`, `ai_messages.agent_id` |
| Personal Memory | `GET/POST/PATCH/DELETE /api/v1/ai/memory` (`ai_suite.py`) → `_load_memory_context()` | `ai_memory_items` |
| RAG Knowledge | `admin/ai/knowledge/*` (`ai.py`) → `ai_knowledge.py` → `public.ai_search_chunks()` | `ai_knowledge_documents`, `ai_knowledge_chunks` (768-dim `gemini-embedding-001`) |
| Learning & Exams | `/api/v1/ai/learning`, `/api/v1/ai/practice-tests/*` (`ai_suite.py`) | `ai_learning_progress`, `ai_practice_tests` |
| Cover Letters | `/api/v1/ai/cover-letters/*` (`ai_suite.py`) | `ai_cover_letters` |
| Resume Tailoring | `POST /api/v1/resumes/tailor` (`resumes.py`) → `ats.py::build_tailored_resume_version` | `resumes`, `resume_versions`, `resume_analysis`, `resume_facts` |
| Career Agent & Approvals | `/api/v1/agent/runs`, `/agent/auto-apply` (prepare-only), `/agent/approvals/{id}/approve` | `agent_runs`, `agent_steps`, `agent_approvals`, `agent_tool_executions`, `applications` |
| File Attachment Preview | `POST /api/v1/ai/attachments/extract` (`ai_suite.py`) → `ai.py::_extract_document_text` | Stateless (in-memory excerpt) |

---

## 3. Confirmed Findings & Architectural Gaps

1. **Monolithic Orchestration (`ai_assistant.py`):** Routing, context assembly, memory loading, RAG retrieval, tool schemas, RBAC checks, tool execution, provider calls, streaming, usage logging, and serialization were coupled inside a single 1,150-line module.
2. **Duplicate Provider Calls (`gemini.py` vs `llm.py`):** Both modules constructed raw `httpx.post` calls to Gemini independently without a shared provider gateway interface (`generate`, `generate_stream`, `generate_structured`, `generate_with_tools`, `cancel`, `estimate_tokens`), task-based routing, or unified cost accounting.
3. **Forced MAstry RAG on General Queries:** `_prepare_turn` invoked `_retrieve_knowledge()` on every message — including greetings, general knowledge, math, and standalone debugging — adding unnecessary embedding latency, token overhead, and irrelevant context noise.
4. **Conversation Lifecycle Gaps:** Missing conversation summarization for long threads, message editing (`parent_message_id`), request idempotency (`request_id`), generation cancellation propagation to backend, server-side conversation search (`?q=`), message pagination, and explicit message completion `status`.
5. **Memory Lifecycle Gaps:** `ai_memory_items` lacked `confidence` and `expires_at` columns; no controlled extraction/consolidation/expiration logic or user-facing provenance/confidence display existed.
6. **RAG Pipeline Gaps:** `ai_knowledge.py::extract_sections()` lacked `.pptx` slide extraction (duplicated only in `ai.py`), lacked lexical+vector hybrid reranking and context compression, and did not expose an explicit `insufficient_evidence` flag when evidence was weak.
7. **Tool Execution Gaps:** Tool handlers accepted raw `dict` arguments without strict Pydantic validation, lacked explicit per-tool execution timeouts/rate limits, and lacked structured learning/coding/research helper tools. Additionally, `registry.py` referenced a stale preferred tool name (`get_my_org_pipeline` instead of `get_recruiter_pipeline`).
8. **Single-Template Resume Engine:** `ats.py::build_tailored_resume_version()` produced one hardcoded Markdown layout regardless of `template_name` — no true multi-template studio, structured rendering, or printable HTML export.
9. **Frontend `/ai` Workspace Gaps:** Lacked edit-and-resubmit on user messages, backend-propagated Stop generation, server-side conversation search, token/cost usage readout, memory provenance/confidence/expiry management, explicit retry button on errors, and multi-template resume selection with HTML/PDF preview.
10. **Model Weight Fine-Tuning Reality:** Verified via `GET /v1beta/tunedModels` (`501 UNIMPLEMENTED`) that the configured Google Gemini Developer API key does **not** expose supervised weight fine-tuning. All behavioral adaptation therefore relies on structured prompts, curated RAG knowledge playbooks, few-shot exemplars, deterministic guardrails, and benchmarked evaluation (`ai_evaluation_records`).
11. **Database & Security Verification:**
    - `0019_agent_approval_security.sql` already enforces payload-bound SHA-256 approvals, 24h expiry, invalidation on mutation, idempotency, and verified application linkage.
    - All 76 Supabase `public` tables have ORM parity (`test_orm_models_match_the_current_supabase_public_table_inventory`).
    - All new columns in this redevelopment are **additive and backward-compatible** (zero `DROP TABLE`, zero destructive migrations).
    - Development tests use SQLite override; production `DATABASE_URL` must always point to Supabase PostgreSQL (`app.main` `/health` reports backend target).

---

## 4. Target Redevelopment Architecture

```
apps/api/app/services/ai/
    __init__.py
    provider_registry.py   # Provider interface + Gemini / OpenAI-compatible / Groq adapters
    model_gateway.py       # Unified generate/stream/structured/tools/cancel/estimate_tokens
    token_manager.py       # Token estimation, context-window budget slicing, cost calculation
    usage_manager.py       # Usage persistence, daily quotas, cost rollups
    safety_engine.py       # Prompt-injection neutralization, untrusted boundaries, grounding checks
    intent_router.py       # Task classification, general-vs-RAG gating, specialist selection
    memory_engine.py       # Extraction, validation, dedupe upsert, expiry, consolidation, isolation
    knowledge_engine.py    # Wrapper around upgraded ai_knowledge.py: rerank, compress, confidence
    tool_registry.py       # Strict Pydantic-validated tool catalog (Learning/Coding/Research/Career/Platform)
    tool_executor.py       # RBAC, ownership, timeout, audit log, rate limit, duplicate suppression
    context_manager.py     # Token-budgeted history + conversation summarization
    conversation_engine.py # CRUD, search, pagination, edit/branch, regenerate, cancel registry
    response_processor.py  # Output validation, source formatting, insufficient-evidence tagging
    orchestrator.py        # Canonical 13-step MAstry AI orchestrator
```

Existing `apps/api/app/services/ai_assistant.py` remains as a clean backward-compatible facade delegating into `app.services.ai.orchestrator`, preserving all existing imports, tests, and API routes.
