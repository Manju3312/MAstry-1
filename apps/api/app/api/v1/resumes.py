from __future__ import annotations

import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, Response
from sqlalchemy.orm import Session
from app.auth.dependencies import require_roles
from app.core.config import settings
from app.core.database import get_db
from app.integrations.supabase_client import create_signed_resume_url, delete_private_object, upload_resume_object
from app.models.entities import Job, Organization, Profile, Resume, ResumeFact, ResumeVersion
from app.schemas.payloads import TailorResumeRequest
from app.services.ats import (
    build_tailored_resume_version,
    calculate_job_match_score,
    extract_document_text,
    extract_resume_facts,
    resolve_default_resume,
)

router = APIRouter(prefix="/resumes", tags=["resumes"])


def _serialize_resume(r: Resume) -> dict:
    return {
        "id": r.id,
        "title": r.title,
        "file_name": r.file_name,
        "file_type": r.file_type,
        "file_size_bytes": r.file_size_bytes,
        "storage_provider": "supabase" if (r.storage_path or "").startswith("supabase://") else "local",
        "raw_text": r.raw_text,
        "is_default": r.is_default,
        "parsed_status": r.parsed_status,
        "created_at": r.created_at.isoformat(),
    }


def _serialize_version(v: ResumeVersion, db: Session) -> dict:
    job = db.get(Job, v.job_id) if v.job_id else None
    org = db.get(Organization, job.organization_id) if job else None
    return {
        "id": v.id,
        "resume_id": v.resume_id,
        "job_id": v.job_id,
        "job_title": job.title if job else None,
        "company_name": org.name if org else None,
        "title": v.title,
        "template_name": v.template_name,
        "content_markdown": v.content_markdown,
        "tailored_summary": v.tailored_summary,
        "ats_score": v.ats_score,
        "diff_notes": v.diff_notes,
        "status": v.status,
        "approved_by_student": v.approved_by_student,
        "created_at": v.created_at.isoformat(),
    }


@router.get("")
def list_resumes(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(Resume).filter_by(user_id=user.id).order_by(Resume.is_default.desc(), Resume.created_at.desc()).all()
    return [_serialize_resume(r) for r in rows]


@router.post("/upload", status_code=201)
async def upload_resume(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    set_default: str | None = Form(default=None),
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in {".pdf", ".docx", ".txt"}:
        raise HTTPException(415, "Upload a PDF, DOCX, or TXT resume.")
    content = await file.read()
    if not content:
        raise HTTPException(400, "Uploaded file is empty.")
    if ext == ".pdf" and not content.startswith(b"%PDF-"):
        raise HTTPException(415, "Invalid PDF file. Please upload a valid PDF resume.")
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"Maximum resume size is {settings.max_upload_mb} MB.")

    safe_name = Path(file.filename or "resume.txt").name
    obj_key = f"{user.id}/{uuid.uuid4().hex}{ext}"
    dest_dir = Path(settings.upload_dir).resolve()
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{user.id}_{uuid.uuid4().hex}{ext}"
    dest.write_bytes(content)

    supa_upload = upload_resume_object(obj_key, content, file.content_type or "application/octet-stream")
    storage_ref = f"supabase://{supa_upload['bucket']}/{obj_key}" if supa_upload.get("uploaded") else str(dest)

    raw_text = extract_document_text(dest, ext)
    want_default = str(set_default or "").strip().lower() in {"true", "1", "yes"}
    has_default = db.query(Resume).filter_by(user_id=user.id, is_default=True).first() is not None
    if want_default and has_default:
        db.query(Resume).filter_by(user_id=user.id).update({"is_default": False})
    resume = Resume(
        user_id=user.id,
        title=(title or "").strip()[:160] or Path(safe_name).stem,
        file_name=safe_name,
        file_type=file.content_type or ext,
        file_size_bytes=len(content),
        storage_path=storage_ref,
        raw_text=raw_text,
        is_default=want_default or (not has_default),
        parsed_status="parsed" if raw_text.strip() else "failed",
    )
    db.add(resume)
    db.flush()

    for f in extract_resume_facts(raw_text):
        db.add(ResumeFact(resume_id=resume.id, **f))
    db.commit()
    db.refresh(resume)
    return _serialize_resume(resume)


@router.post("/{resume_id}/set-default")
def set_default_resume(resume_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    r = db.get(Resume, resume_id)
    if not r or r.user_id != user.id:
        raise HTTPException(404, "Resume not found.")
    db.query(Resume).filter_by(user_id=user.id).update({"is_default": False})
    r.is_default = True
    db.commit()
    return _serialize_resume(r)


@router.patch("/{resume_id}")
def update_resume(
    resume_id: str,
    payload: dict,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    r = db.get(Resume, resume_id)
    if not r or r.user_id != user.id:
        raise HTTPException(404, "Resume not found.")
    if "title" in payload:
        clean_title = str(payload["title"] or "").strip()[:160]
        if len(clean_title) < 2:
            raise HTTPException(422, "Resume title must be at least 2 characters.")
        r.title = clean_title
    if payload.get("is_default") is True:
        db.query(Resume).filter_by(user_id=user.id).update({"is_default": False})
        r.is_default = True
    db.commit()
    db.refresh(r)
    return _serialize_resume(r)


@router.delete("/{resume_id}")
def delete_resume(
    resume_id: str,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    from app.models.entities import AICoverLetter, Application, OpportunityApplication, ResumeAnalysis
    r = db.get(Resume, resume_id)
    if not r or r.user_id != user.id:
        raise HTTPException(404, "Resume not found.")
    was_default = bool(r.is_default)
    sp = r.storage_path or ""

    # Explicitly detach SET NULL refs and delete child rows for SQLite parity
    ver_ids = [v.id for v in db.query(ResumeVersion).filter_by(resume_id=r.id).all()]
    if ver_ids:
        db.query(Application).filter(Application.resume_version_id.in_(ver_ids)).update({"resume_version_id": None}, synchronize_session=False)
    db.query(Application).filter_by(resume_id=r.id).update({"resume_id": None})
    db.query(OpportunityApplication).filter_by(resume_id=r.id).update({"resume_id": None})
    db.query(AICoverLetter).filter_by(resume_id=r.id).update({"resume_id": None})
    db.query(ResumeFact).filter_by(resume_id=r.id).delete()
    db.query(ResumeAnalysis).filter_by(resume_id=r.id).delete()
    db.query(ResumeVersion).filter_by(resume_id=r.id).delete()
    db.delete(r)
    db.flush()

    if was_default:
        nxt = db.query(Resume).filter_by(user_id=user.id).order_by(Resume.created_at.desc()).first()
        if nxt:
            nxt.is_default = True
    db.commit()

    # Best-effort file cleanup after DB commit
    if sp.startswith("supabase://"):
        parts = sp.removeprefix("supabase://").split("/", 1)
        if len(parts) == 2:
            delete_private_object(parts[0], parts[1])
    elif sp:
        try:
            lp = Path(sp)
            if lp.exists() and lp.is_file():
                lp.unlink()
        except OSError:
            pass

    return {"deleted": True, "id": resume_id}


@router.get("/{resume_id}/download")
def download_resume(resume_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    r = db.get(Resume, resume_id)
    if not r or r.user_id != user.id:
        raise HTTPException(404, "Resume not found.")
    sp = r.storage_path or ""
    if sp.startswith("supabase://"):
        parts = sp.removeprefix("supabase://").split("/", 1)
        if len(parts) == 2:
            signed = create_signed_resume_url(parts[1])
            if signed:
                return {"download_url": signed, "file_name": r.file_name, "provider": "supabase"}
    local_path = Path(sp)
    if sp and not sp.startswith("supabase://") and local_path.exists():
        import re as _re
        safe_fname = _re.sub(r"[^A-Za-z0-9_.-]+", "_", r.file_name).strip("_") or "resume"
        return FileResponse(
            path=str(local_path),
            media_type=r.file_type or "application/octet-stream",
            filename=safe_fname,
        )
    import re as _re
    safe_fname = _re.sub(r"[^A-Za-z0-9_.-]+", "_", Path(r.file_name).stem).strip("_") or "resume"
    return PlainTextResponse(
        content=r.raw_text or "",
        headers={"Content-Disposition": f'attachment; filename="{safe_fname}.txt"'},
    )


@router.post("/{resume_id}/analyze/{job_id}")
def analyze_resume(resume_id: str, job_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    r = resolve_default_resume(user.id, db, resume_id=resume_id)
    job = db.get(Job, job_id)
    if not r:
        raise HTTPException(404, "Resume not found.")
    if not job:
        raise HTTPException(404, "Job not found.")
    return calculate_job_match_score(r.raw_text, job)


@router.post("/tailor", status_code=201)
def tailor_resume(payload: TailorResumeRequest, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    job = db.get(Job, payload.job_id)
    if not job:
        raise HTTPException(404, "Target job not found.")
    version = build_tailored_resume_version(user, job, db, resume_id=payload.resume_id, template_name=payload.template_name)
    return _serialize_version(version, db)


@router.get("/versions")
def list_resume_versions(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(ResumeVersion).filter_by(user_id=user.id).order_by(ResumeVersion.created_at.desc()).all()
    return [_serialize_version(v, db) for v in rows]


@router.post("/versions/{version_id}/approve")
def approve_version(version_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    v = db.get(ResumeVersion, version_id)
    if not v or v.user_id != user.id:
        raise HTTPException(404, "Resume version not found.")
    from datetime import datetime, timezone
    v.approved_by_student = True
    v.status = "approved"
    v.approved_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize_version(v, db)


@router.delete("/versions/{version_id}")
def delete_version(version_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    from app.models.entities import Application
    v = db.get(ResumeVersion, version_id)
    if not v or v.user_id != user.id:
        raise HTTPException(404, "Resume version not found.")
    db.query(Application).filter_by(resume_version_id=v.id).update({"resume_version_id": None})
    db.delete(v)
    db.commit()
    return {"deleted": True, "id": version_id}


@router.get("/templates")
def get_resume_templates():
    """Return available ATS-safe resume templates for tailoring & preview."""
    from app.services.resume_templates import list_resume_templates
    return {"templates": list_resume_templates()}


@router.get("/versions/{version_id}/render")
def render_version_html_preview(
    version_id: str,
    template: str | None = None,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    from app.services.resume_templates import render_resume_html
    v = db.get(ResumeVersion, version_id)
    if not v or v.user_id != user.id:
        raise HTTPException(404, "Resume version not found.")
    html_doc = render_resume_html(v.content_markdown, template or v.template_name, title=v.title)
    return HTMLResponse(content=html_doc)


@router.get("/versions/{version_id}/download")
def download_version(
    version_id: str,
    format: str = "pdf",
    template: str | None = None,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    v = db.get(ResumeVersion, version_id)
    if not v or v.user_id != user.id:
        raise HTTPException(404, "Resume version not found.")
    import re as _re
    from app.services.resume_templates import (
        render_resume_docx,
        render_resume_html,
        render_resume_pdf,
        resolve_template_id,
    )

    safe_base = _re.sub(r"[^A-Za-z0-9_.-]+", "_", v.title).strip("_") or "resume"
    fmt = (format or "pdf").strip().lower()
    tpl_id = resolve_template_id(template or v.template_name)

    if fmt == "pdf":
        pdf_bytes = render_resume_pdf(v.content_markdown, tpl_id, title=v.title)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_base}_{tpl_id}.pdf"'},
        )
    if fmt == "docx":
        docx_bytes = render_resume_docx(v.content_markdown, tpl_id, title=v.title)
        return Response(
            content=docx_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{safe_base}_{tpl_id}.docx"'},
        )
    if fmt == "html":
        html_doc = render_resume_html(v.content_markdown, tpl_id, title=v.title)
        return HTMLResponse(
            content=html_doc,
            headers={"Content-Disposition": f'attachment; filename="{safe_base}_{tpl_id}.html"'},
        )
    return PlainTextResponse(
        content=v.content_markdown,
        headers={"Content-Disposition": f'attachment; filename="{safe_base}.md"'},
    )
