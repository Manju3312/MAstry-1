# MAstry™ — AI Architecture (LangGraph Career Agent)

1. **Core Safety Invariant**: The AI Career Agent NEVER submits an application without explicit student approval recorded in `agent_approvals` and `application_consents`.
2. **Fact-Preserving Resume Tailoring**: Every `resume_version` references extracted `resume_facts` from the candidate's default `resumes` row. Missing JD keywords are surfaced transparently as optional review items, never fabricated as past experience.
3. **13 Allowlisted Tools** (`ai/tools/career_tools.py`):
   - `check_candidate_readiness`, `parse_default_resume`, `search_verified_jobs`, `check_job_eligibility`, `calculate_job_match`, `tailor_resume_for_job`, `compare_resume_versions`, `generate_application_answers`, `prepare_application`, `request_user_approval`, `apply_to_verified_job`, `list_my_applications`, `prepare_mock_interview`.
4. **Execution Graph** (`ai/graphs/career_agent_graph.py`):
   `validate_readiness` → `discover_and_score_jobs` → `tailor_resumes` → `prepare_approvals` → `await_human_approval` (checkpointed) → `execute_approved_submissions`.
5. **Prompt Injection Guardrails**: Job descriptions and user prompts are sanitized before any LLM call; tool allowlists prevent arbitrary actions.
