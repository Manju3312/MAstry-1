# MAstry AI — Evaluation & Benchmarking

## Dual Evaluation Strategy

MAstry AI is evaluated with **both** deterministic checks (zero API cost, zero LLM-judge flakiness) and live Gemini + Supabase `pgvector` evaluations persisted to `public.ai_evaluation_records`.

### 1. Deterministic Benchmark (`infrastructure/scripts/benchmark_mastry_ai.py`)

Covers:
- Intent routing & specialist selection accuracy
- RAG gating precision (platform/recruiter/policy queries trigger RAG; greetings, pure math, and standalone debugging skip forced RAG)
- English & Telugu-English (`te-en`, Latin + Telugu script) detection
- Prompt-injection detection & secret redaction recall
- Token budget & history trimming compliance
- Multi-template resume rendering (`6` templates) & XSS escaping

Run locally:
```bash
uv run python infrastructure/scripts/benchmark_mastry_ai.py
```

Latest saved output: `data/ai_dataset/cleaned/deterministic_benchmark.json` (gitignored).

### 2. Live RAG & LLM Evaluation (`infrastructure/scripts/eval_mastry_ai.py`)

- Probes live Supabase `pgvector` (`ai_search_chunks`) across core MAstry behavioral categories (7/7 = 100.0% hit rate verified).
- Evaluates 14 stratified held-out cases across all 12 `MAI-*` categories plus prompt-injection defense and recruiter fairness.
- Note on model tuning: Google Gemini Developer API returns `501 UNIMPLEMENTED` on `GET /v1beta/tunedModels` for this API key, so behavioral improvement uses curated `pgvector` playbooks (15 published docs including `MAstry AI Advanced Intelligence & Multi-Template Resume Playbook`), structured prompts, and Pydantic-validated tools.
