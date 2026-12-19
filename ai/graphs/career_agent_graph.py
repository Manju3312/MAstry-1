"""LangGraph-powered MAstry™ Career Agent workflow with human-in-the-loop approval."""
from __future__ import annotations

import re
import time
from datetime import datetime, timezone
from typing import Any, cast
from typing_extensions import TypedDict
from langgraph.graph import END, StateGraph
from sqlalchemy.orm import Session
from ai.tools.career_tools import (
    calculate_job_match,
    check_candidate_readiness,
    compare_resume_versions,
    generate_application_answers,
    parse_default_resume,
    prepare_application,
    record_tool_exec,
    request_user_approval,
    search_verified_jobs,
    tailor_resume_for_job,
)
from app.models.entities import AgentRun, AgentStep, Organization, Profile, Resume


class AgentGraphState(TypedDict, total=False):
    run_id: str
    user_id: str
    prompt: str
    limit: int
    resume_id: str | None
    readiness: dict[str, Any]
    default_resume: dict[str, Any]
    matched_jobs: list[dict[str, Any]]
    approvals: list[dict[str, Any]]
    status: str


def _extract_prompt_filters(prompt: str) -> dict[str, Any]:
    low = prompt.lower()
    num_match = re.search(r"\b(\d+|five|three|ten)\b", low)
    words_to_nums = {"five": 5, "three": 3, "ten": 10}
    limit = 5
    if num_match:
        raw = num_match.group(1)
        limit = words_to_nums.get(raw, int(raw) if raw.isdigit() else 5)
    limit = max(1, min(limit, 10))

    city = ""
    for c in ("hyderabad", "bangalore", "bengaluru", "pune", "mumbai", "delhi", "chennai", "vadodara", "remote"):
        if c in low:
            city = c
            break

    emp_type = "internship" if "intern" in low else "full_time" if "full" in low else ""
    query_terms = [t for t in ("ai", "ml", "python", "react", "frontend", "backend", "data", "software", "engineer") if t in low]
    return {"limit": limit, "city": city, "employment_type": emp_type, "query": " ".join(query_terms)}


def run_career_agent_workflow(
    user: Profile,
    prompt: str,
    db: Session,
    resume_id: str | None = None,
    target_job_id: str | None = None,
) -> AgentRun:
    filters = _extract_prompt_filters(prompt)
    run = AgentRun(user_id=user.id, prompt=prompt, status="running", current_step="validate_readiness")
    db.add(run)
    db.flush()

    def add_step(order: int, name: str, summary: str, output: dict) -> None:
        db.add(AgentStep(run_id=run.id, step_order=order, step_name=name, status="completed", summary=summary, output_json=output))
        run.current_step = name
        db.flush()

    def node_readiness(state: AgentGraphState) -> AgentGraphState:
        t0 = time.perf_counter()
        readiness = check_candidate_readiness(user, db)
        record_tool_exec(db, run.id, "check_candidate_readiness", {"user_id": user.id}, readiness, t0)

        t1 = time.perf_counter()
        parsed = parse_default_resume(user, db, resume_id=state.get("resume_id"))
        record_tool_exec(db, run.id, "parse_default_resume", {"resume_id": state.get("resume_id")}, parsed, t1)

        add_step(1, "Candidate Readiness & Default Resume", f"Checked profile readiness and default resume ({parsed.get('file_name') or 'Profile Baseline'}).", {"readiness": readiness, "default_resume": parsed})
        return {**state, "readiness": readiness, "default_resume": parsed}

    def node_discover(state: AgentGraphState) -> AgentGraphState:
        t0 = time.perf_counter()
        if target_job_id:
            from app.models.entities import Job
            j = db.get(Job, target_job_id)
            jobs = [j] if j and j.status == "published" and j.verification_status == "verified" else []
        else:
            jobs = search_verified_jobs(
                db,
                query=filters["query"],
                city=filters["city"],
                employment_type=filters["employment_type"],
                limit=filters["limit"],
            )
            if not jobs:
                jobs = search_verified_jobs(db, limit=filters["limit"])
        record_tool_exec(db, run.id, "search_verified_jobs", filters, {"count": len(jobs)}, t0)

        resume_row = db.get(Resume, state["default_resume"]["resume_id"]) if state["default_resume"].get("resume_id") else None
        raw_text = resume_row.raw_text if resume_row else ""
        matched: list[dict[str, Any]] = []
        for job in jobs:
            t1 = time.perf_counter()
            m = calculate_job_match(user, job, db, resume_text=raw_text)
            record_tool_exec(db, run.id, "calculate_job_match", {"job_id": job.id}, {"score": m["score"], "eligible": m["eligibility_passed"]}, t1)
            org = db.get(Organization, job.organization_id)
            matched.append({
                "job_id": job.id,
                "job_title": job.title,
                "company_name": org.name if org else "Company",
                "city": job.city or job.country,
                "work_mode": job.work_mode,
                "score": m["score"],
                "eligible": m["eligibility_passed"],
                "matched_keywords": m["matched_keywords"],
                "missing_keywords": m["missing_keywords"],
            })
        matched.sort(key=lambda x: x["score"], reverse=True)
        add_step(2, "Job Discovery & Match Scoring", f"Evaluated {len(matched)} verified jobs against your default resume.", {"matched_jobs": matched})
        return {**state, "matched_jobs": matched}

    def node_tailor_and_prepare(state: AgentGraphState) -> AgentGraphState:
        from app.models.entities import Job
        resume_row = db.get(Resume, state["default_resume"]["resume_id"]) if state["default_resume"].get("resume_id") else None
        approvals_out: list[dict[str, Any]] = []
        for item in state.get("matched_jobs", []):
            job = db.get(Job, item["job_id"])
            if not job:
                continue
            t0 = time.perf_counter()
            version = tailor_resume_for_job(user, job, db, resume_id=state.get("resume_id"))
            record_tool_exec(db, run.id, "tailor_resume_for_job", {"job_id": job.id}, {"version_id": version.id, "ats_score": version.ats_score}, t0)

            t1 = time.perf_counter()
            comp = compare_resume_versions(resume_row, version)
            record_tool_exec(db, run.id, "compare_resume_versions", {"version_id": version.id}, comp, t1)

            t2 = time.perf_counter()
            answers = generate_application_answers(user, job, db)
            record_tool_exec(db, run.id, "generate_application_answers", {"job_id": job.id}, answers, t2)

            t3 = time.perf_counter()
            approval = prepare_application(run.id, user, job, version, answers, db)
            req = request_user_approval(approval)
            record_tool_exec(db, run.id, "request_user_approval", {"approval_id": approval.id}, req, t3)

            approvals_out.append({
                "approval_id": approval.id,
                "job_id": job.id,
                "job_title": job.title,
                "company_name": item["company_name"],
                "ats_score": version.ats_score,
                "resume_version_id": version.id,
                "resume_title": version.title,
                "payload_hash": approval.payload_hash,
                "expires_at": approval.expires_at.isoformat() if approval.expires_at else None,
                "status": approval.status,
                "matched_keywords": item["matched_keywords"],
                "missing_keywords": item["missing_keywords"],
                "prepared_answers": answers,
            })

        add_step(3, "Tailor Resumes & Prepare Approvals", f"Built {len(approvals_out)} tailored resume versions awaiting your explicit approval.", {"approvals_count": len(approvals_out)})
        return {**state, "approvals": approvals_out, "status": "awaiting_approval" if approvals_out else "completed"}

    graph = StateGraph(cast(Any, AgentGraphState))
    graph.add_node("readiness", node_readiness)
    graph.add_node("discover", node_discover)
    graph.add_node("tailor_and_prepare", node_tailor_and_prepare)
    graph.set_entry_point("readiness")
    graph.add_edge("readiness", "discover")
    graph.add_edge("discover", "tailor_and_prepare")
    graph.add_edge("tailor_and_prepare", END)
    compiled = graph.compile()

    final_state = compiled.invoke({
        "run_id": run.id,
        "user_id": user.id,
        "prompt": prompt,
        "limit": filters["limit"],
        "resume_id": resume_id,
    })

    run.status = final_state.get("status", "awaiting_approval")
    run.checkpoint_state = {
        "readiness": final_state.get("readiness"),
        "default_resume": final_state.get("default_resume"),
        "matched_count": len(final_state.get("matched_jobs", [])),
    }
    if run.status == "completed":
        run.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(run)
    return run
