"""Shared single-source-of-truth helpers for Job Application Requirements,
Typed Custom Questions, Student Prefill, Validation, and Immutable Snapshots.
"""
from __future__ import annotations

import copy
import re
from typing import Any
from urllib.parse import urlparse

from sqlalchemy.orm import Session

from app.models.entities import (
    Certification,
    Education,
    Experience,
    Job,
    JobApplicationQuestion,
    Profile,
    Project,
    Resume,
    StudentProfile,
    UserSkill,
)

ALLOWED_REQUIREMENT_MODES = {"required", "optional", "hidden"}
LOCKED_REQUIRED_STANDARD_FIELDS = ("full_name", "email", "phone", "resume")
ALLOWED_QUESTION_TYPES = (
    "short_answer",
    "long_answer",
    "yes_no",
    "single_select",
    "multiple_select",
    "number",
    "url",
    "date",
)

# Forbidden fields that must never be configured or requested on job applications.
DISALLOWED_FIELDS = {"profile_photo", "avatar_url", "current_location", "location"}

DEFAULT_APPLICATION_REQUIREMENTS: dict[str, dict[str, str]] = {
    "standard": {
        "full_name": "required",
        "email": "required",
        "phone": "required",
        "resume": "required",
        "linkedin_url": "optional",
        "github_url": "optional",
        "portfolio_url": "optional",
    },
    "education": {
        "college_name": "optional",
        "degree": "optional",
        "branch": "optional",
        "current_year": "optional",
        "current_semester": "optional",
        "graduation_year": "optional",
        "cgpa": "optional",
        "backlogs": "optional",
    },
    "professional": {
        "experience_level": "optional",
        "previous_company": "optional",
        "previous_role": "optional",
        "work_experience": "optional",
        "internship_experience": "optional",
        "technical_skills": "optional",
        "certifications": "optional",
        "projects": "optional",
    },
}


def normalize_application_requirements(raw: dict[str, Any] | None) -> dict[str, dict[str, str]]:
    """Merge recruiter config with defaults, strip disallowed fields, and lock core identity fields."""
    out = copy.deepcopy(DEFAULT_APPLICATION_REQUIREMENTS)
    if not isinstance(raw, dict):
        return out
    for section, defaults in DEFAULT_APPLICATION_REQUIREMENTS.items():
        incoming = raw.get(section)
        if not isinstance(incoming, dict):
            continue
        for key in defaults:
            if key in DISALLOWED_FIELDS:
                continue
            val = incoming.get(key)
            if isinstance(val, str) and val.lower().strip() in ALLOWED_REQUIREMENT_MODES:
                out[section][key] = val.lower().strip()
            elif isinstance(val, bool):
                out[section][key] = "required" if val else "optional"
    # Core identity fields must always stay required.
    for locked in LOCKED_REQUIRED_STANDARD_FIELDS:
        out["standard"][locked] = "required"
    return out


def validate_custom_question_fields(
    question_text: str,
    question_type: str,
    options: list[str] | None,
) -> tuple[str, str, list[str]]:
    text = (question_text or "").strip()
    if len(text) < 2:
        raise ValueError("Question title must be at least 2 characters.")
    qtype = (question_type or "short_answer").strip().lower()
    if qtype not in ALLOWED_QUESTION_TYPES:
        raise ValueError(f"Unsupported question type '{qtype}'.")
    clean_opts = [str(o).strip() for o in (options or []) if str(o).strip()]
    if qtype in {"single_select", "multiple_select"} and len(clean_opts) < 2:
        raise ValueError(f"'{qtype}' questions require at least 2 answer options.")
    if qtype not in {"single_select", "multiple_select"}:
        clean_opts = []
    return text, qtype, clean_opts


def serialize_custom_question(q: JobApplicationQuestion) -> dict[str, Any]:
    return {
        "id": q.id,
        "job_id": q.job_id,
        "question_text": q.question_text,
        "question_description": q.question_description,
        "question_type": q.question_type,
        "options": list(q.options or []),
        "is_required": bool(q.is_required),
        "display_order": int(q.display_order or 0),
        "created_at": q.created_at.isoformat() if q.created_at else None,
        "updated_at": q.updated_at.isoformat() if q.updated_at else None,
    }


def _is_valid_url(value: str) -> bool:
    if not value:
        return True
    parsed = urlparse(value.strip())
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def _clean_url(value: str | None) -> str:
    raw = (value or "").strip()
    if not raw:
        return ""
    if not re.match(r"^https?://", raw, re.I):
        raw = f"https://{raw}"
    return raw


def build_student_prefill(user: Profile, db: Session) -> dict[str, Any]:
    """Fetch real prefilled Personal, Educational, and Professional details from existing tables."""
    sp = db.get(StudentProfile, user.id)
    links = dict(sp.social_links or {}) if sp else {}
    edus = db.query(Education).filter_by(user_id=user.id).order_by(Education.end_year.desc().nullslast()).all()
    exps = db.query(Experience).filter_by(user_id=user.id).all()
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    projects = db.query(Project).filter_by(user_id=user.id).all()
    certs = db.query(Certification).filter_by(user_id=user.id).all()
    resumes = (
        db.query(Resume)
        .filter_by(user_id=user.id)
        .order_by(Resume.is_default.desc(), Resume.created_at.desc())
        .all()
    )

    work_exps = [x for x in exps if (x.employment_type or "").lower() != "internship"]
    intern_exps = [x for x in exps if (x.employment_type or "").lower() == "internship"]
    latest_work = work_exps[0] if work_exps else None
    is_experienced = bool(work_exps or (sp and (sp.experience_months or 0) > 0))

    primary_edu = edus[0] if edus else None
    work_summary = "\n".join(
        f"{x.title} at {x.company_name}" + (f" ({x.start_date or ''} - {x.end_date or ('Present' if x.is_current else '')})" if (x.start_date or x.end_date or x.is_current) else "")
        for x in work_exps
    )
    intern_summary = "\n".join(
        f"{x.title} at {x.company_name}" + (f" ({x.start_date or ''} - {x.end_date or ('Present' if x.is_current else '')})" if (x.start_date or x.end_date or x.is_current) else "")
        for x in intern_exps
    )
    projects_summary = "\n".join(
        f"{p.title}" + (f": {p.description}" if p.description else "")
        for p in projects
    )
    certs_summary = "\n".join(
        f"{c.name}" + (f" — {c.issuer}" if c.issuer else "")
        for c in certs
    )

    return {
        "personal": {
            "full_name": user.full_name or "",
            "email": user.email or "",
            "phone": user.phone or "",
            "linkedin_url": str(links.get("linkedin") or links.get("linkedin_url") or ""),
            "github_url": str(links.get("github") or links.get("github_url") or ""),
            "portfolio_url": str(links.get("portfolio") or links.get("portfolio_url") or links.get("website") or ""),
        },
        "education": {
            "college_name": (sp.college_name if sp and sp.college_name else (primary_edu.institution_name if primary_edu else "")),
            "degree": (sp.degree if sp and sp.degree else (primary_edu.degree if primary_edu else "")),
            "branch": (sp.branch if sp and sp.branch else (primary_edu.branch if primary_edu and primary_edu.branch else "")),
            "current_year": sp.current_year if sp and sp.current_year else "",
            "current_semester": sp.current_semester if sp and sp.current_semester else "",
            "graduation_year": sp.graduation_year if sp and sp.graduation_year else (primary_edu.end_year if primary_edu else None),
            "cgpa": float(sp.cgpa) if sp and sp.cgpa is not None else (primary_edu.grade if primary_edu and primary_edu.grade else ""),
            "backlogs": (
                "yes" if (sp and sp.has_backlogs is True)
                else "no" if (sp and sp.has_backlogs is False)
                else ""
            ),
        },
        "professional": {
            "experience_level": "experienced" if is_experienced else "fresher",
            "previous_company": latest_work.company_name if latest_work else "",
            "previous_role": latest_work.title if latest_work else "",
            "work_experience": work_summary,
            "internship_experience": intern_summary,
            "technical_skills": ", ".join(skills),
            "certifications": certs_summary,
            "projects": projects_summary,
        },
        "resumes": [
            {
                "id": r.id,
                "title": r.title,
                "file_name": r.file_name,
                "file_type": r.file_type,
                "file_size_bytes": r.file_size_bytes,
                "is_default": r.is_default,
                "storage_provider": "supabase" if (r.storage_path or "").startswith("supabase://") else "local",
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in resumes
        ],
    }


def validate_and_build_application(
    job: Job,
    reqs: dict[str, dict[str, str]],
    custom_questions: list[JobApplicationQuestion],
    personal_in: dict[str, Any] | None,
    education_in: dict[str, Any] | None,
    professional_in: dict[str, Any] | None,
    question_answers_in: list[dict[str, Any]] | None,
    legacy_answers_in: dict[str, str] | None,
    resume_selected: bool,
    *,
    strict: bool = True,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Validate application details against recruiter requirements and build immutable snapshot + answers."""
    p_in = personal_in or {}
    e_in = education_in or {}
    pr_in = professional_in or {}

    personal = {
        "full_name": str(p_in.get("full_name") or "").strip(),
        "email": str(p_in.get("email") or "").strip().lower(),
        "phone": str(p_in.get("phone") or "").strip(),
        "linkedin_url": _clean_url(p_in.get("linkedin_url")),
        "github_url": _clean_url(p_in.get("github_url")),
        "portfolio_url": _clean_url(p_in.get("portfolio_url")),
    }
    backlogs_raw = str(e_in.get("backlogs") or "").strip().lower()
    education = {
        "college_name": str(e_in.get("college_name") or "").strip(),
        "degree": str(e_in.get("degree") or "").strip(),
        "branch": str(e_in.get("branch") or "").strip(),
        "current_year": str(e_in.get("current_year") or "").strip(),
        "current_semester": str(e_in.get("current_semester") or "").strip(),
        "graduation_year": str(e_in.get("graduation_year") or "").strip(),
        "cgpa": str(e_in.get("cgpa") or "").strip(),
        "backlogs": backlogs_raw if backlogs_raw in {"yes", "no"} else "",
    }
    exp_level_raw = str(pr_in.get("experience_level") or "fresher").strip().lower()
    exp_level = "experienced" if exp_level_raw == "experienced" else "fresher"
    professional = {
        "experience_level": exp_level,
        "previous_company": str(pr_in.get("previous_company") or "").strip(),
        "previous_role": str(pr_in.get("previous_role") or "").strip(),
        "work_experience": str(pr_in.get("work_experience") or "").strip(),
        "internship_experience": str(pr_in.get("internship_experience") or "").strip(),
        "technical_skills": str(pr_in.get("technical_skills") or "").strip(),
        "certifications": str(pr_in.get("certifications") or "").strip(),
        "projects": str(pr_in.get("projects") or "").strip(),
    }

    if strict:
        # Validate URLs when supplied (even if optional!)
        for url_key, label in (
            ("linkedin_url", "LinkedIn Profile URL"),
            ("github_url", "GitHub Profile URL"),
            ("portfolio_url", "Portfolio Website URL"),
        ):
            if personal[url_key] and not _is_valid_url(personal[url_key]):
                raise ValueError(f"Please enter a valid {label}.")

        # Standard required checks (Portfolio/LinkedIn/GitHub remain optional unless recruiter marks required!)
        std_labels = {
            "full_name": "Full Name",
            "email": "Email Address",
            "phone": "Mobile Number",
            "linkedin_url": "LinkedIn Profile URL",
            "github_url": "GitHub Profile URL",
            "portfolio_url": "Portfolio Website URL",
        }
        for key, label in std_labels.items():
            if reqs["standard"].get(key) == "required" and not personal.get(key):
                raise ValueError(f"{label} is required.")
        if reqs["standard"].get("resume") == "required" and not resume_selected:
            raise ValueError("Please select or upload a resume (PDF) before submitting.")

        edu_labels = {
            "college_name": "College / University Name",
            "degree": "Degree",
            "branch": "Specialization / Branch",
            "current_year": "Current Academic Year",
            "current_semester": "Current Semester",
            "graduation_year": "Graduation Year",
            "cgpa": "CGPA / Percentage",
            "backlogs": "Backlogs (Yes / No)",
        }
        for key, label in edu_labels.items():
            if reqs["education"].get(key) == "required" and not education.get(key):
                raise ValueError(f"{label} is required for this job.")

        prof_labels = {
            "experience_level": "Fresher / Experienced",
            "previous_company": "Previous Company Name",
            "previous_role": "Previous Job Role",
            "work_experience": "Work Experience",
            "internship_experience": "Internship Experience",
            "technical_skills": "Technical Skills",
            "certifications": "Certifications",
            "projects": "Projects",
        }
        for key, label in prof_labels.items():
            # For freshers, previous company and previous role must stay optional.
            if exp_level == "fresher" and key in {"previous_company", "previous_role", "work_experience"}:
                continue
            if reqs["professional"].get(key) == "required" and not professional.get(key):
                raise ValueError(f"{label} is required for this job.")

    # Custom question answers (indexed by question_id and fallback text)
    by_qid: dict[str, Any] = {}
    extra_notes: list[dict[str, Any]] = []
    for item in (question_answers_in or []):
        qid = str(item.get("question_id") or "").strip()
        qtxt = str(item.get("question_text") or "").strip()
        ans = item.get("answer")
        if qid:
            by_qid[qid] = ans
        elif qtxt:
            extra_notes.append({"question_id": None, "question_text": qtxt, "answer": ans})

    structured_answers: list[dict[str, Any]] = []
    legacy_map = dict(legacy_answers_in or {})
    matched_legacy_keys: set[str] = set()

    for q in custom_questions:
        raw_val = by_qid.get(q.id)
        if raw_val is None and q.question_text in legacy_map:
            raw_val = legacy_map[q.question_text]
            matched_legacy_keys.add(q.question_text)

        if isinstance(raw_val, list):
            clean_list = [str(v).strip() for v in raw_val if str(v).strip()]
            text_val = ", ".join(clean_list)
            json_val: Any = clean_list
        elif isinstance(raw_val, bool):
            text_val = "Yes" if raw_val else "No"
            json_val = raw_val
        else:
            text_val = str(raw_val).strip() if raw_val is not None else ""
            json_val = text_val

        if strict and q.is_required and not text_val:
            raise ValueError(f"Please answer the required question: \"{q.question_text}\"")

        if strict and text_val:
            if q.question_type == "number":
                try:
                    float(text_val)
                except ValueError as exc:
                    raise ValueError(f"Question \"{q.question_text}\" requires a valid number.") from exc
            elif q.question_type == "url" and not _is_valid_url(_clean_url(text_val)):
                raise ValueError(f"Question \"{q.question_text}\" requires a valid URL.")
            elif q.question_type == "yes_no" and text_val.lower() not in {"yes", "no"}:
                raise ValueError(f"Question \"{q.question_text}\" must be Yes or No.")
            elif q.question_type == "single_select" and q.options and text_val not in q.options:
                raise ValueError(f"Please pick a valid option for \"{q.question_text}\".")
            elif q.question_type == "multiple_select" and q.options:
                chosen = json_val if isinstance(json_val, list) else [v.strip() for v in text_val.split(",") if v.strip()]
                if any(c not in q.options for c in chosen):
                    raise ValueError(f"Invalid selection for \"{q.question_text}\".")

        if text_val:
            structured_answers.append({
                "question_id": q.id,
                "question_text_snapshot": q.question_text,
                "question_type": q.question_type,
                "answer_text": text_val,
                "answer_json": json_val,
            })

    for note in extra_notes:
        t = str(note["answer"] or "").strip() if not isinstance(note["answer"], list) else ", ".join(str(x) for x in note["answer"])
        if t:
            structured_answers.append({
                "question_id": None,
                "question_text_snapshot": note["question_text"],
                "question_type": "long_answer",
                "answer_text": t,
                "answer_json": note["answer"],
            })

    for k, v in legacy_map.items():
        if k in matched_legacy_keys:
            continue
        t = str(v or "").strip()
        if t:
            structured_answers.append({
                "question_id": None,
                "question_text_snapshot": k,
                "question_type": "long_answer",
                "answer_text": t,
                "answer_json": t,
            })

    snapshot = {
        "job_title": job.title,
        "personal": personal,
        "education": education,
        "professional": professional,
        "requirements_snapshot": reqs,
    }
    return snapshot, structured_answers
