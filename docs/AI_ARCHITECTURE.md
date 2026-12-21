# MAstry AI — Unified Intelligence Architecture

MAstry AI is a single unified, ChatGPT-style assistant integrated directly inside the existing MAstry FastAPI + Next.js + Supabase (`pgvector`) platform. There are no disconnected AI microservices or duplicate chat databases.

## Core Modules (`apps/api/app/services/ai/`)

- **`orchestrator.py`** — Canonical 13-step turn lifecycle (auth, quota, conversation/idempotency, routing, memory, gated RAG, rolling summary, tool loop, model gateway, redaction, streaming/cancellation, persistence, usage/cost tracking).
- **`model_gateway.py` & `provider_registry.py`** — Unified `ModelProvider` interface (`generate`, `generate_stream`, `generate_structured`, `generate_with_tools`, `cancel`, `estimate_tokens`) wrapping the hardened Gemini client (`gemini.py`) and thread-safe `CancellationRegistry`.
- **`intent_router.py`** — Weighted specialist routing (reusing `services/ai_agents/registry.py`), English & Telugu-English (`te-en`) detection, task classification (`coding`, `math`, `tutor`, `exam`, `resume`, `research`, `career`, `recruiter`, `general`), and smart RAG gating (general math/code/greetings skip forced MAstry docs).
- **`token_manager.py` & `usage_manager.py`** — Unicode/Telugu-aware token estimation, context-window budget allocation, history trimming, rolling daily quota enforcement, and cost tracking (`ai_usage_logs.estimated_cost_usd`, `task_type`).
- **`safety_engine.py`** — Prompt-injection neutralization, `<untrusted_data>` framing, and API-key/DSN secret redaction.
- **`memory_engine.py`** — User-isolated long-term memory with `confidence` (inferred capped `<= 0.75`), `provenance` protection (inferred never overwrites verified/user-stated), case-insensitive dedupe upsert, expiration, consolidation, and conservative explicit memory extraction.
- **`knowledge_engine.py` + `ai_knowledge.py`** — Provenance-preserving extraction (PDF, DOCX, **PPTX**, CSV, JSON, Markdown, HTML, TXT), word-boundary chunking, 768-dim `gemini-embedding-001` vectors, hybrid pgvector + FTS + keyword retrieval, lexical+vector reranking, untrusted-data sanitization, `low_confidence` / `insufficient_evidence` signals.
- **`tool_registry.py` & `tool_executor.py`** — Strict Pydantic input schemas, RBAC enforcement, write-approval hard blocks, duplicate suppression, total-call cap (`4/turn`), and durable logging (`ai_tool_execution_logs`).
- **`context_manager.py` & `conversation_engine.py`** — Token-budgeted history, rolling conversation summarization (`ai_conversations.summary`), search (`?q=`), paginated messages, edit-and-branch (`parent_message_id`), request idempotency (`request_id`), and backend cancel propagation.
- **`response_processor.py`** — Output secret redaction and canonical message serialization.

## Multi-Template Resume Engine (`apps/api/app/services/resume_templates.py`)

6 ATS-safe, XSS-escaped, print-to-PDF ready templates:
`mastry-classic`, `modern-executive`, `tech-minimal`, `campus-fresher`, `academic-cv`, `compact-sidebar`.

Endpoints:
- `GET /api/v1/resumes/templates`
- `POST /api/v1/resumes/tailor` (honors validated `template_name`)
- `GET /api/v1/resumes/versions/{version_id}/render?template=...`
- `GET /api/v1/resumes/versions/{version_id}/download?format=md|html&template=...`

## Backward Compatibility

`apps/api/app/services/ai_assistant.py` acts as a facade delegating directly into `app.services.ai.orchestrator`, `conversation_engine`, and `response_processor`. All existing routes, tools, and tests remain intact.

## Schema Additions (`0020_ai_architecture_upgrade.sql`)

Additive-only (zero new tables, zero `DROP TABLE`):
- `ai_conversations`: `summary`
- `ai_messages`: `parent_message_id`, `request_id`, `status` (`complete|incomplete|cancelled|error`)
- `ai_memory_items`: `confidence` (`0..1`), `expires_at`
- `ai_usage_logs`: `estimated_cost_usd`, `task_type`
