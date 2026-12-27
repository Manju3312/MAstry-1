"""Branded transactional email templates for MHAstry™.

Every template returns (subject, html_body, text_body). HTML is responsive,
uses the MHAstry palette, and always ships a plain-text alternative.
No secrets, OTPs, or tokens are ever embedded in logs — templates only
receive already-generated content.
"""
from __future__ import annotations

PRIMARY = "#075BCC"
DARK = "#071B4B"
GREEN = "#138A62"
MUTED = "#5B6472"
BG = "#F4F7FB"
BORDER = "#E2E8F0"


def _layout(title: str, body_html: str, cta_text: str = "", cta_url: str = "") -> str:
    cta = ""
    if cta_text and cta_url:
        cta = (
            f'<tr><td align="center" style="padding:8px 0 24px;">'
            f'<a href="{cta_url}" style="display:inline-block;background:{PRIMARY};color:#ffffff;'
            f'font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;'
            f'text-decoration:none;padding:13px 32px;border-radius:10px;">{cta_text}</a></td></tr>'
        )
    return f"""<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:{BG};font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{BG};padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid {BORDER};border-radius:16px;overflow:hidden;">
  <tr><td style="background:{DARK};padding:22px 32px;">
    <span style="color:#ffffff;font-size:22px;font-weight:800;letter-spacing:-0.5px;">MHAstry&#8482;</span>
    <span style="color:#9DB8E8;font-size:12px;margin-left:10px;">LEARN &bull; SKILL &bull; APPLY &bull; GET HIRED</span>
  </td></tr>
  <tr><td style="padding:32px;">
    <h1 style="margin:0 0 16px;font-size:20px;color:{DARK};">{title}</h1>
    {body_html}
    {cta}
  </td></tr>
  <tr><td style="padding:20px 32px;border-top:1px solid {BORDER};">
    <p style="margin:0;font-size:12px;color:{MUTED};line-height:1.6;">
      You received this email because you have a MHAstry&trade; account.
      Manage notification preferences from your dashboard settings.
    </p>
    <p style="margin:8px 0 0;font-size:12px;color:{MUTED};">&copy; MHAstry&trade; — India</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>"""


def _p(text: str) -> str:
    return f'<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">{text}</p>'


def _code_block(code: str) -> str:
    return (
        f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr>'
        f'<td style="background:#EFF8FF;border:1px solid #BBD8F5;border-radius:12px;padding:16px 28px;">'
        f'<span style="font-size:30px;font-weight:800;letter-spacing:10px;color:{PRIMARY};">{code}</span>'
        f'</td></tr></table>'
    )


def verification_email(code: str, purpose: str = "verify_email", web_origin: str = "") -> tuple[str, str, str]:
    is_reset = purpose == "reset_password"
    subject = "Reset your MHAstry™ password" if is_reset else "Verify your MHAstry™ email"
    intro = (
        "We received a request to reset your MHAstry&trade; password. Enter this code to continue:"
        if is_reset else
        "Welcome to MHAstry&trade;! Enter this code to verify your email address and activate your account:"
    )
    expiry = "This code expires in <b>10 minutes</b>." if is_reset else "This code expires in <b>10 minutes</b>."
    warn = "If you didn't request a password reset, you can safely ignore this email — your password stays unchanged."
    html = _layout(
        "Password Reset" if is_reset else "Verify Your Email",
        _p(intro) + _code_block(code) + _p(expiry + " Never share this code with anyone.") + _p(f'<span style="color:{MUTED};font-size:13px;">{warn if is_reset else "If you didn't create a MHAstry&trade; account, ignore this email."}</span>'),
    )
    text = f"{intro}\n\n{code}\n\nExpires in 10 minutes. Never share this code."
    return subject, html, text


def welcome_email(full_name: str, web_origin: str = "") -> tuple[str, str, str]:
    subject = "Welcome to MHAstry™ — your career journey starts here"
    body = (
        _p(f"Hi {full_name},")
        + _p("Your MHAstry&trade; account is ready. Discover verified jobs, tailor your resume with the AI Career Agent, and track every application in one place.")
    )
    html = _layout("Welcome to MHAstry™", body, "Explore Jobs", f"{web_origin}/jobs")
    text = f"Hi {full_name},\n\nYour MHAstry account is ready. Explore jobs: {web_origin}/jobs"
    return subject, html, text


def application_confirmation_email(
    candidate_name: str,
    job_title: str,
    org_name: str,
    web_origin: str,
    *,
    location: str = "",
    work_mode: str = "",
    application_id: str = "",
    submitted_at: str = "",
) -> tuple[str, str, str]:
    from html import escape as _esc

    safe_name = _esc(candidate_name or "Candidate")
    safe_title = _esc(job_title or "the role")
    safe_org = _esc(org_name or "the employer")
    subject = f"Application submitted: {job_title} at {org_name}"

    details: list[tuple[str, str]] = [("Role", safe_title), ("Company", safe_org)]
    if location or work_mode:
        loc_parts = [p for p in (location.strip(), work_mode.replace("_", " ").title().strip()) if p]
        if loc_parts:
            details.append(("Location / Mode", _esc(" · ".join(loc_parts))))
    if application_id:
        details.append(("Application ID", _esc(application_id[:8].upper())))
    if submitted_at:
        details.append(("Submitted", _esc(submitted_at)))

    rows_html = "".join(
        f'<tr><td style="padding:6px 0;font-size:13px;color:{MUTED};width:140px;">{k}</td>'
        f'<td style="padding:6px 0;font-size:14px;color:{DARK};font-weight:bold;">{v}</td></tr>'
        for k, v in details
    )
    summary_card = (
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="background:#F8FAFC;border:1px solid {BORDER};border-radius:12px;padding:14px 18px;margin:14px 0 20px;">'
        f'{rows_html}</table>'
    )
    details_txt = "\n".join(f"- {k}: {v}" for k, v in [
        ("Role", job_title),
        ("Company", org_name),
        *([] if not (location or work_mode) else [("Location / Mode", " · ".join(p for p in (location.strip(), work_mode.replace("_", " ").title().strip()) if p))]),
        *([] if not application_id else [("Application ID", application_id[:8].upper())]),
        *([] if not submitted_at else [("Submitted", submitted_at)]),
    ])
    body = (
        _p(f"Hi {safe_name},")
        + _p(f"You have successfully applied for <b>{safe_title}</b> at <b>{safe_org}</b> on MHAstry&trade;. Here is your confirmation summary:")
        + summary_card
        + _p("Track status updates, recruiter replies, and interview schedules anytime from your student dashboard.")
    )
    html = _layout("Application Confirmation", body, "Track My Applications", f"{web_origin}/dashboard")
    text = (
        f"Hi {candidate_name},\n\n"
        f"You have successfully applied for {job_title} at {org_name} on MHAstry.\n\n"
        f"{details_txt}\n\n"
        f"Track your application: {web_origin}/dashboard"
    )
    return subject, html, text


def new_applicant_alert_email(org_name: str, candidate_name: str, candidate_email: str, job_title: str, applicants_url: str) -> tuple[str, str, str]:
    subject = f"New application: {candidate_name} applied for {job_title}"
    body = (
        _p(f"Hi {org_name} team,")
        + _p(f"<b>{candidate_name}</b> ({candidate_email}) just applied for <b>{job_title}</b> on MHAstry&trade;.")
    )
    html = _layout("New Application Received", body, "Review Applicants", applicants_url)
    text = f"Hi {org_name} team,\n\n{candidate_name} ({candidate_email}) applied for {job_title}.\nReview: {applicants_url}"
    return subject, html, text


def application_status_email(
    candidate_name: str,
    job_title: str,
    org_name: str,
    status: str,
    web_origin: str,
    reply_message: str = "",
) -> tuple[str, str, str]:
    pretty = status.replace("_", " ").title()
    subject = f"Application update: {job_title} — {pretty}"
    note_clean = (reply_message or "").strip()
    reply_html = (
        f'<div style="background:#EFF8FF;border-left:4px solid {PRIMARY};padding:12px 16px;border-radius:8px;margin:12px 0 18px;">'
        f'<p style="margin:0 0 4px;font-size:12px;font-weight:bold;color:{DARK};">Message from {org_name}:</p>'
        f'<p style="margin:0;font-size:14px;color:#1e293b;line-height:1.5;">{note_clean}</p></div>'
        if note_clean
        else ""
    )
    reply_txt = f"\n\nMessage from {org_name}:\n{note_clean}" if note_clean else ""
    body = (
        _p(f"Hi {candidate_name},")
        + _p(f"Your application for <b>{job_title}</b> at <b>{org_name}</b> is now <b style=\"color:{PRIMARY};\">{pretty}</b>.")
        + reply_html
    )
    html = _layout("Application Update", body, "View Application", f"{web_origin}/dashboard")
    text = f"Hi {candidate_name},\n\nYour application for {job_title} at {org_name} is now {pretty}.{reply_txt}\n{web_origin}/dashboard"
    return subject, html, text


def interview_invite_email(candidate_name: str, job_title: str, org_name: str, title: str, when: str, link: str, web_origin: str) -> tuple[str, str, str]:
    subject = f"Interview scheduled: {title} — {job_title}"
    body = (
        _p(f"Hi {candidate_name},")
        + _p(f"<b>{org_name}</b> scheduled an interview for your <b>{job_title}</b> application.")
        + _p(f"<b>{title}</b><br/>When: {when}" + (f"<br/><a href=\"{link}\" style=\"color:{PRIMARY};\">Join meeting</a>" if link else ""))
    )
    html = _layout("Interview Scheduled", body, "View Details", f"{web_origin}/dashboard/applications")
    text = f"Hi {candidate_name},\n\nInterview for {job_title} at {org_name}: {title} on {when}." + (f"\nMeeting: {link}" if link else "")
    return subject, html, text


def org_verification_email(org_name: str, approved: bool, note: str, web_origin: str) -> tuple[str, str, str]:
    subject = f"MHAstry™ organization verification {'approved' if approved else 'update'}"
    verdict = "approved" if approved else "needs attention"
    body = (
        _p(f"The verification request for <b>{org_name}</b> was <b>{verdict}</b>.")
        + (_p(f"Note: {note}") if note else "")
    )
    html = _layout("Organization Verification", body, "Open Recruiter Portal", f"{web_origin}/recruiter/dashboard")
    text = f"Organization verification for {org_name}: {verdict}. {note or ''}"
    return subject, html, text


def admin_alert_email(event: str, detail: str, admin_url: str = "") -> tuple[str, str, str]:
    subject = f"[MHAstry Admin] {event}"
    body = _p(f"<b>{event}</b>") + _p(detail)
    html = _layout("Admin Alert", body, "Open Admin Panel", admin_url or None)
    text = f"{event}\n\n{detail}"
    return subject, html, text


def security_alert_email(user_name: str, event: str, web_origin: str) -> tuple[str, str, str]:
    subject = "Security alert — MHAstry™ account activity"
    body = (
        _p(f"Hi {user_name},")
        + _p(f"We detected account activity that may need your attention: <b>{event}</b>.")
        + _p("If this wasn't you, reset your password immediately and review your active sessions.")
    )
    html = _layout("Security Alert", body, "Review Security Settings", f"{web_origin}/dashboard/settings/security")
    text = f"Hi {user_name},\n\nSecurity alert: {event}. If this wasn't you, reset your password."
    return subject, html, text
