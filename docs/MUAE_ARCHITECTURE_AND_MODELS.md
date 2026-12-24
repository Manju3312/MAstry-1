# MAstry Unified AI Engine (M-UAE) — Architecture, Models, Datasets & Production Plan

> **Core Principle:** *One Intelligence. Every Learning and Hiring Need.*
> Student and recruiter capabilities share **one central orchestrator**, **one model gateway**, **one RAG knowledge infrastructure**, **one memory system**, **one tool registry**, and **one training/evaluation pipeline** — differentiated strictly by authenticated RBAC role, task classification, and scoped permissions.

---

## 1. Unified Architecture

```mermaid
flowchart TD
    UI["Next.js Web App (Student & Recruiter Portals)"] --> GW["Unified FastAPI AI Gateway (/api/v1/ai/*)"]
    GW --> AUTH["JWT Auth, RBAC & Org-Tenant Isolation"]
    AUTH --> ORCH["Canonical Orchestrator (apps/api/app/services/ai/orchestrator.py)"]
    ORCH --> ROUTER["Intent Router & Language Detector (en / te-en)"]
    ORCH --> CTX["Context Manager (Learner Snapshot + Verification Checklists)"]
    ORCH --> MEM["Unified Memory Engine (ai_memory_items, user-isolated)"]
    ORCH --> RAG["Unified RAG Engine (Supabase pgvector + Cohere Rerank)"]
    ORCH --> TOOLS["Unified Tool Executor (Pydantic-validated, RBAC-checked)"]
    ORCH --> MGW["Unified Model Gateway (model_gateway.py)"]
    MGW --> SH["Self-Hosted Runtime (vLLM / Ollama: Qwen2.5-14B-Instruct)"]
    MGW --> EXT["Optional Failover: Groq -> Cohere -> Gemini"]
    ORCH --> SAFE["Safety Engine (Prompt-Injection Defense & Secret Redaction)"]
    ORCH --> OBS["Usage, Latency, Cost, Tool Logs & Eval Records (Supabase)"]
```

### Key Code Locations (Reused, Zero Duplication)
- **Gateway & API**: `apps/api/app/api/v1/ai.py`, `ai_suite.py`, `agent.py`, `muae.py`
  - `POST /api/v1/ai/chat`, `/chat/stream`, `/chat/cancel`, `/execute`, `/feedback`, `/evaluate`, `/bulk-screen`
  - `GET /api/v1/ai/health`, `/models`, `/conversations`, `/usage`, `/tool-logs`, `/agents`, `/memory`, `/learning`
- **Orchestrator Core**: `apps/api/app/services/ai/` (`orchestrator.py`, `intent_router.py`, `context_manager.py`, `memory_engine.py`, `knowledge_engine.py`, `model_gateway.py`, `provider_registry.py`, `tool_registry.py`, `tool_executor.py`, `response_processor.py`, `safety_engine.py`, `token_manager.py`, `usage_manager.py`)
- **Runtime Clients**: `self_hosted_client.py` (vLLM/Ollama), `groq_client.py`, `cohere_client.py`, `gemini.py`
- **Serving Configs**: `infrastructure/ai/vllm_config.yaml`, `serve_vllm.sh`, `serve_vllm.ps1`
- **Unified Training Pipeline**: `ai/training/schema.py`, `dataset_pipeline.py`, `build_seed_dataset.py`, `train_qlora.py`, `configs/muae_qlora_qwen.yaml`
- **Unified Benchmark**: `ai/evaluators/muae_benchmark.py`

---

## 2. Open-Weight Model Selection & Comparison Matrix

| Model | License | Commercial Use | Params / Active | Context | Strengths for M-UAE | Min GPU (4-bit / bf16) | Recommendation |
|---|---|---|---|---|---|---|---|
| **Qwen2.5-14B-Instruct** | Apache-2.0 | Yes | 14B | 32K (128K YaRN) | Strong coding, math, DSA, JSON, tool calling, multilingual | 1×16GB (AWQ/4-bit) / 1×40GB (bf16) | **Primary Default** |
| **Qwen2.5-32B-Instruct** | Apache-2.0 | Yes | 32B | 32K (128K YaRN) | Higher reasoning & resume/recruiter nuance | 1×24GB (4-bit) / 1×80GB (bf16) | **Scale-Up Production** |
| **Qwen2.5-7B-Instruct** | Apache-2.0 | Yes | 7B | 32K | Low-latency local dev & laptop testing (Ollama) | 1×8GB / Apple Silicon | **Local Dev Default** |
| **Mistral-Small-24B** | Apache-2.0 | Yes | 24B | 32K | Crisp European/English prose & instructions | 1×24GB (4-bit) / 1×80GB (bf16) | Alternative |
| **Llama-3.3-70B-Instruct** | Llama 3.3 Community | Conditional (<700M MAU) | 70B | 128K | Very strong reasoning; requires multi-GPU | 2×80GB (bf16) / 1×48GB (4-bit) | Only if budget allows |

**Why Qwen2.5-14B-Instruct (Apache-2.0) is the recommended M-UAE primary self-hosted model:**
- Clean Apache-2.0 commercial license (zero MAU cap or downstream restrictions).
- Native tool-calling (`hermes` parser in vLLM), reliable strict JSON output, strong coding/DSA/math, and solid multilingual handling.
- Fits comfortably on a **single L40S (48GB) or A100 (40GB)** in `bfloat16` with prefix caching enabled.

### Current Runtime Status (Honest Report)
- **Live active providers configured today** (`.env`): **Groq** (`openai/gpt-oss-120b` / `qwen/qwen3.8-27b` / `openai/gpt-oss-20b`) → **Cohere** (`command-a-plus-05-2026` / `command-a-03-2025` + `rerank-v4.0-fast`) → **Gemini** (`gemini-3-flash-preview` / `gemini-3.5-flash-lite` + `gemini-embedding-001`).
- **Self-hosted runtime (`SelfHostedProvider`)**: fully implemented and ready; requires pointing `SELF_HOSTED_LLM_BASE_URL` at a running vLLM/Ollama server and setting `AI_PRIMARY_PROVIDER=self_hosted`.
- **Fine-tuned LoRA weights**: **not yet trained** — this repo contains the validated dataset pipeline, seed dataset, QLoRA config, and `train_qlora.py` script ready to execute once a CUDA GPU host and reviewed dataset (≥50+ high-quality examples; recommended 5,000–25,000+) are provisioned.

---

## 3. Dataset Sourcing & Licensing Governance

| Source | Domain / Category | License | Commercial OK | PII Rule |
|---|---|---|---|---|
| **MAstry Original Curriculum & Playbooks** (`docs/ai_knowledge/*.md`) | DSA, Coding, All Subjects, Exams, IT & Non-IT Careers, Interviews | `mastry-original` | Yes | Zero PII |
| **ESCO (European Skills, Competences, Qualifications & Occupations)** | Skill taxonomy, role-skill mapping | `eu-esco-cc-by-4.0` | Yes (with attribution) | Zero PII |
| **O*NET Database** | Occupational tasks, competencies, education requirements | `onet-cc-by-4.0` | Yes (with attribution) | Zero PII |
| **Open Educational Resources (OpenStax, MIT OCW CC-BY)** | Math, Physics, Chemistry, Biology, Economics, Engineering | `cc-by-4.0` | Yes (with attribution) | Zero PII |
| **Official Language/Framework Docs** (check per-repo license) | Python, PostgreSQL, React, TypeScript | `apache-2.0` / `mit` / `bsd-3-clause` | Yes | Zero PII |
| **Synthetic Resumes & Job Descriptions** | Resume parsing, JD structuring, fair matching | `synthetic-clean` | Yes | Synthetic only |
| **Consented, Anonymized Employer/Student Data** | Real recruitment & feedback improvement | `explicitly_consented` | Only with signed consent | Strip name/email/phone/ID before ingest |
| **Scraped copyrighted textbooks / unconsented resumes** | *PROHIBITED* | Rejected | **NO** | **Blocked by `dataset_pipeline.py`** |

Every record conforms to `ai/training/schema.py` (`TrainingRecord`) and passes automated license, consent, PII, quality-score, reviewer-approval, and SHA-256 deduplication gates before entering stratified `train / validation / test` splits.

---

## 4. Hardware & GPU Cost Estimation (Indicative Cloud Rates)

| Stage | Workload | Recommended Hardware | Serving Setup | Indicative Monthly Cost |
|---|---|---|---|---|
| **Local Dev** | Smoke tests, UI, API, RAG | Existing laptop (CPU / Ollama 7B) or optional cloud APIs | Ollama `qwen2.5:7b-instruct` or existing Groq/Cohere/Gemini keys | \$0 – \$25 |
| **Pilot / Beta** (< 500 DAU) | Live student & recruiter chat + bulk screening | 1× NVIDIA L4 (24GB, 4-bit) or 1× A10G (24GB) | vLLM single instance + Redis + Supabase | ~\$250 – \$550 |
| **Production** (1K–10K DAU) | Concurrent streaming + RAG + async bulk resume queues | 1× L40S (48GB) or 1× A100 (40–80GB) in `bf16` | vLLM prefix caching + auto-scale replica + Supabase pgvector + Redis | ~\$900 – \$1,800 |
| **High Scale** (10K+ DAU) | Peak campus/hiring traffic + periodic QLoRA retrains | 2× A100-80GB (tensor-parallel / HA) + on-demand training GPU | vLLM cluster behind LB + Celery/RQ bulk workers | ~\$2,500 – \$5,500+ |
| **One-Time QLoRA Fine-Tune** | 10K–25K examples, Qwen2.5-14B, 2 epochs | 1× A100-80GB (rented ~2–6 hours) | `ai/training/train_qlora.py` | ~\$5 – \$20 per run |

*(Prices vary by region and cloud provider — spot/reserved instances lower production costs significantly.)*

---

## 5. Production Deployment, Monitoring & Rollback

1. **Zero-downtime model switching**: Switch between `self_hosted` (vLLM), `groq`, `cohere`, and `gemini` via `AI_PRIMARY_PROVIDER` without rewriting application code.
2. **Release gate for LoRA adapters**: Run `python ai/evaluators/muae_benchmark.py` and confirm `all_passed: true` across **education, interview, resume, job matching (Precision@K/Recall@K/fairness), recruiter routing, and agent security** before enabling `MUAE_LORA_ADAPTER_PATH` in `infrastructure/ai/serve_vllm.sh`.
3. **Rollback**: Remove/revert `MUAE_LORA_ADAPTER_PATH` (or swap `SELF_HOSTED_LLM_MODEL` to previous tagged checkpoint) and restart vLLM; API gateway continues serving seamlessly via backup providers during restart.
4. **Monitoring**: Existing Supabase tables (`ai_usage_logs`, `ai_tool_execution_logs`, `ai_evaluation_records`, `ai_feedback`) plus `GET /api/v1/ai/health` track latency, token counts, cost estimates, error categories, reranker mode, and RAG chunk coverage without storing raw secrets.
5. **Bulk Resume Processing**: `POST /api/v1/ai/bulk-screen` enforces recruiter org-membership isolation, 5 MB per-file cap, max 50 files/batch, prompt-injection sanitization, transparent **30/25/20/10/10/5** scoring weights, `unknown` field labeling, and explicit human-review disclaimers.
