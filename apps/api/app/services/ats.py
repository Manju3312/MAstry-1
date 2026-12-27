from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from sqlalchemy.orm import Session
from ai.evaluators.education_evaluator import evaluate_tailored_truthfulness
from ai.prompts.education_domain import MASTRY_RESUME_TAILOR_PROMPT
from app.integrations.llm import chat_json
from app.models.entities import (
    Job,
    JobSkill,
    Profile,
    Resume,
    ResumeAnalysis,
    ResumeFact,
    ResumeVersion,
    StudentProfile,
    UserSkill,
)


def extract_document_text(path: Path, extension: str) -> str:
    if extension == ".txt":
        return path.read_text(encoding="utf-8", errors="ignore")
    if extension == ".pdf":
        try:
            import fitz
            with fitz.open(path) as doc:
                return "\n".join(str(page.get_text()) for page in doc)
        except Exception:
            return ""
    if extension == ".docx":
        try:
            from docx import Document
            return "\n".join(p.text for p in Document(str(path)).paragraphs)
        except Exception:
            return ""
    return ""


def extract_resume_facts(raw_text: str) -> list[dict[str, Any]]:
    facts: list[dict[str, Any]] = []
    known_skills = [
        "Python", "FastAPI", "React", "Next.js", "TypeScript", "JavaScript", "SQL", "PostgreSQL",
        "Supabase", "Tailwind", "Machine Learning", "LangGraph", "AI", "Docker", "Git", "Java",
        "Node.js", "C++", "Pandas", "TensorFlow", "PyTorch", "Excel", "Power BI", "Figma",
        "Embedded C", "Verilog", "MATLAB", "AutoCAD", "SolidWorks", "PCB Design", "PLC/SCADA", "IoT",
        "Financial Modeling", "Valuation", "Tally", "Product Strategy", "Market Research",
        "Bioinformatics", "Clinical Trials", "PCR", "Pharmacovigilance", "User Research", "SEO",
    ]
    lower = raw_text.lower()
    for sk in known_skills:
        if sk.lower() in lower:
            facts.append({"fact_type": "skill", "fact_text": sk, "structured_json": {"skill": sk}})
    for line in raw_text.splitlines():
        clean = line.strip()
        if not clean:
            continue
        if any(k in clean.lower() for k in ("b.tech", "b.e", "mca", "b.sc", "cgpa", "university", "college")):
            facts.append({"fact_type": "education", "fact_text": clean[:240], "structured_json": {}})
        elif clean.startswith("-") or clean.startswith("•"):
            facts.append({"fact_type": "project", "fact_text": clean.lstrip("-• ").strip()[:280], "structured_json": {}})
    return facts


def calculate_job_match_score(
    resume_text: str,
    job: Job,
    student: StudentProfile | None = None,
    user_skills: list[str] | None = None,
) -> dict[str, Any]:
    text_lower = (resume_text or "").lower()
    combined_lower = text_lower + " " + " ".join(s.lower() for s in (user_skills or []))
    required = [s.skill_name for s in job.skills if s.is_required] or [s.skill_name for s in job.skills]
    if not required:
        required = list({
            w for w in re.findall(r"[A-Za-z][A-Za-z0-9+#.]{2,20}", job.title + " " + job.description)
            if w.lower() not in {"the", "and", "for", "with", "will", "this", "that", "from", "your", "build", "work"}
        })[:8]

    matched = sorted([s for s in required if s.lower() in combined_lower])
    missing = sorted([s for s in required if s.lower() not in combined_lower])
    skill_pct = round(100 * len(matched) / max(len(required), 1))

    desc_tokens = {
        t for t in re.findall(r"[a-z0-9+#.]{3,}", job.description.lower())
        if t not in {"the", "and", "for", "with", "you", "our", "will", "this", "that", "are", "from", "have"}
    }
    kw_pct = round(100 * len([t for t in desc_tokens if t in combined_lower]) / max(len(desc_tokens), 1))
    sections = sum(1 for s in ("summary", "education", "skills", "project", "experience") if s in text_lower)
    structure_pct = min(100, sections * 20)
    completeness_pct = min(100, round(len(resume_text) / 8)) if resume_text else 40

    score = round(skill_pct * 0.5 + kw_pct * 0.25 + structure_pct * 0.15 + completeness_pct * 0.10)
    if student and job.city and student.preferred_locations:
        if any(job.city.lower() in loc.lower() for loc in student.preferred_locations):
            score = min(100, score + 5)

    eligibility_passed = True
    eligibility_reasons: list[str] = []
    if student and job.graduation_years and student.graduation_year:
        if student.graduation_year not in job.graduation_years:
            eligibility_passed = False
            eligibility_reasons.append(f"Graduation year {student.graduation_year} not in {job.graduation_years}")
    if student and job.eligibility_rules:
        min_cgpa = job.eligibility_rules.get("min_cgpa")
        if min_cgpa and student.cgpa and float(student.cgpa) < float(min_cgpa):
            eligibility_passed = False
            eligibility_reasons.append(f"CGPA {student.cgpa} below minimum {min_cgpa}")
    if not eligibility_reasons:
        eligibility_reasons.append("Meets baseline role eligibility rules.")

    label = "Strong match" if score >= 75 else "Moderate match" if score >= 55 else "Needs tailoring"
    return {
        "score": max(0, min(100, score)),
        "label": label,
        "matched_keywords": matched,
        "missing_keywords": missing,
        "eligibility_passed": eligibility_passed,
        "eligibility_reasons": eligibility_reasons,
        "breakdown": {
            "required_skill_match": skill_pct,
            "job_keyword_coverage": kw_pct,
            "resume_structure": structure_pct,
            "content_completeness": completeness_pct,
        },
    }


def resolve_default_resume(user_id: str, db: Session, resume_id: str | None = None) -> Resume | None:
    if resume_id:
        r = db.get(Resume, resume_id)
        if r and r.user_id == user_id:
            return r
        return None
    r = db.query(Resume).filter_by(user_id=user_id, is_default=True).first()
    if r:
        return r
    return db.query(Resume).filter_by(user_id=user_id).order_by(Resume.created_at.desc()).first()


def _job_match_target(*, title: str, description: str, city: str | None, country: str, work_mode: str) -> Any:
    """Lightweight stand-in so deterministic match scoring also works for a pasted
    company/job description that is not a published MHAstry job."""
    return SimpleNamespace(
        title=title,
        description=description,
        city=city,
        country=country or "India",
        work_mode=work_mode or "hybrid",
        skills=[],
        graduation_years=[],
        eligibility_rules={},
    )


def build_tailored_resume_version(
    user: Profile,
    job: Job,
    db: Session,
    resume_id: str | None = None,
    template_name: str = "mastry-clean",
) -> ResumeVersion:
    return _build_tailored_resume_version(
        user,
        db,
        job=job,
        title=job.title,
        company_name=job.organization.name if job.organization else "Company",
        description=job.description or "",
        responsibilities=job.responsibilities or "",
        work_mode=job.work_mode or "",
        city=job.city,
        country=job.country or "India",
        resume_id=resume_id,
        template_name=template_name,
    )


def tailor_resume_for_description(
    user: Profile,
    db: Session,
    *,
    job_title: str,
    company_name: str,
    company_description: str,
    resume_id: str | None = None,
    template_name: str = "mastry-clean",
) -> ResumeVersion:
    """Tailor the user's default resume against a free-text company/job description
    (e.g. a JD pasted into the AI assistant). Produces a draft ResumeVersion with no
    job linkage; all facts are still preserved from the default resume."""
    return _build_tailored_resume_version(
        user,
        db,
        job=None,
        title=(job_title or "").strip() or "Target Role",
        company_name=(company_name or "").strip() or "Company",
        description=(company_description or "").strip(),
        responsibilities="",
        work_mode="",
        city=None,
        country="India",
        resume_id=resume_id,
        template_name=template_name,
    )


def _build_tailored_resume_version(
    user: Profile,
    db: Session,
    *,
    job: Job | None,
    title: str,
    company_name: str,
    description: str,
    responsibilities: str = "",
    work_mode: str = "",
    city: str | None = None,
    country: str = "India",
    resume_id: str | None = None,
    template_name: str = "mastry-clean",
) -> ResumeVersion:
    student = db.get(StudentProfile, user.id)
    user_skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    resume = resolve_default_resume(user.id, db, resume_id=resume_id)

    if resume and resume.raw_text.strip():
        base_text = resume.raw_text.strip()
        source_label = resume.file_name
    else:
        base_text = (
            f"{user.full_name}\n"
            f"{student.headline if student and student.headline else 'Student & Job Seeker'}\n"
            f"Education: {student.degree if student else ''} {student.branch if student else ''} "
            f"(Class of {student.graduation_year if student else 'N/A'}, CGPA {student.cgpa if student else 'N/A'})\n"
            f"Skills: {', '.join(user_skills)}"
        ).strip()
        source_label = "Default Profile Baseline"
        if not resume:
            resume = Resume(
                user_id=user.id,
                title="Default Resume (Profile Baseline)",
                file_name="default-profile-resume.txt",
                file_type="text/plain",
                file_size_bytes=len(base_text.encode("utf-8")),
                storage_path="profile-baseline",
                raw_text=base_text,
                is_default=True,
                parsed_status="parsed",
            )
            db.add(resume)
            db.flush()

    match_target = job if job is not None else _job_match_target(
        title=title, description=description, city=city, country=country, work_mode=work_mode
    )
    match = calculate_job_match_score(base_text, match_target, student, user_skills)
    matched_str = ", ".join(match["matched_keywords"]) or "Foundational software & problem-solving"
    missing_str = ", ".join(match["missing_keywords"]) or "None"
    summary = (
        f"Targeting {title} at {company_name} ({work_mode or 'Flexible'}, {city or country}). "
        f"Built from default resume '{source_label}' emphasizing verified skills: {matched_str}."
    )
    llm_tailored = chat_json(
        MASTRY_RESUME_TAILOR_PROMPT,
        (
            f"Education: {student.degree if student else 'Degree'} {student.branch if student else ''} "
            f"(Batch {student.graduation_year if student else 'N/A'}, CGPA {student.cgpa if student else 'N/A'})\n"
            f"Verified Skills: {', '.join(user_skills)}\n"
            f"Target Job: {title} at {company_name}\n"
            f"Job Description: {description}\nResponsibilities: {responsibilities}\n\n"
            f"Default Resume:\n{base_text[:6000]}"
        ),
    )
    llm_notes: list[dict[str, str]] = []
    tailored_skills_str = matched_str
    tailored_bullets: list[str] = []
    if llm_tailored:
        cand_sum = llm_tailored.get("tailored_summary")
        if isinstance(cand_sum, str) and cand_sum.strip():
            candidate_summary = cand_sum.strip()
            if evaluate_tailored_truthfulness(base_text, candidate_summary)["passed"]:
                summary = candidate_summary
        cand_skills = llm_tailored.get("prioritized_skills")
        if isinstance(cand_skills, list):
            verified_skills = [
                str(s).strip()
                for s in cand_skills
                if str(s).strip() and (str(s).strip().lower() in base_text.lower() or str(s).strip().lower() in {u.lower() for u in user_skills})
            ]
            if verified_skills:
                tailored_skills_str = ", ".join(verified_skills[:12])
        cand_bullets = llm_tailored.get("tailored_highlights")
        if isinstance(cand_bullets, list):
            for b in cand_bullets[:5]:
                b_txt = str(b).strip().lstrip("-• ").strip()
                if b_txt and evaluate_tailored_truthfulness(base_text, b_txt)["passed"]:
                    tailored_bullets.append(b_txt)
        for note in (llm_tailored.get("highlighted_notes") or [])[:4]:
            if isinstance(note, str) and note.strip():
                llm_notes.append({"section": "AI Resume Advisor", "change": note.strip()})

    highlights_block = (
        "\n## Role-Aligned Experience & Project Highlights\n" + "\n".join(f"- {b}" for b in tailored_bullets) + "\n"
        if tailored_bullets
        else ""
    )

    content_md = f"""# {user.full_name}
{user.email}{f' | {user.phone}' if user.phone else ''} | {city or (student.preferred_locations[0] if student and student.preferred_locations else 'India')}

## Target Summary ({title} — {company_name})
{summary}

## Core Skills Matched to Job Description
{tailored_skills_str}
{highlights_block}
## Education & Verified Profile
{f"{student.degree or ''} {student.branch or ''} — {student.college_name or ''}".strip() or 'Verified MHAstry Candidate'}

## Verified Candidate Record (Preserved from Default Resume: {source_label})
{base_text}

---
### MHAstry Fact-Preservation & Gap Review
- **Baseline ATS Score:** {match['score']}/100 ({match['label']})
- **Matched JD Keywords:** {matched_str}
- **Optional Keywords to Add Only If Verified:** {missing_str}
"""
    tailored_match = calculate_job_match_score(content_md, match_target, student, user_skills)
    best_ats_score = max(match["score"], tailored_match["score"])
    diff_notes = [
        {"section": "Target Summary", "change": f"Added tailored summary aligned to {title} at {company_name}."},
        {"section": "Core Skills", "change": f"Prioritized matched JD skills: {matched_str}."},
        {"section": "ATS Optimization", "change": f"ATS compatibility scored {best_ats_score}/100 (baseline {match['score']}/100)."},
        {"section": "Source Preservation", "change": f"All facts preserved from '{source_label}' without fabrication."},
    ] + llm_notes

    from app.services.resume_templates import resolve_template_id
    safe_template = resolve_template_id(template_name)

    version = ResumeVersion(
        user_id=user.id,
        resume_id=resume.id,
        job_id=job.id if job is not None else None,
        title=f"{title} @ {company_name} — Tailored Resume",
        template_name=safe_template,
        content_markdown=content_md,
        tailored_summary=summary,
        ats_score=best_ats_score,
        diff_notes=diff_notes,
        status="draft",
        approved_by_student=False,
    )
    db.add(version)
    if job is not None:
        db.add(ResumeAnalysis(
            resume_id=resume.id,
            job_id=job.id,
            ats_score=best_ats_score,
            matched_keywords=tailored_match["matched_keywords"],
            missing_keywords=tailored_match["missing_keywords"],
            recommendations=[f"Highlight {k} in project bullets if experienced." for k in tailored_match["missing_keywords"][:4]],
        ))
    db.commit()
    db.refresh(version)
    return version
