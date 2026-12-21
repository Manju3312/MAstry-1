"""Multi-template ATS-safe resume renderer (Markdown + print-ready HTML).

All dynamic fields are strictly HTML-escaped so untrusted resume content can
never execute scripts when previewed or downloaded as printable HTML/PDF.
"""
from __future__ import annotations

import html
import re
from typing import Any

RESUME_TEMPLATES: dict[str, dict[str, Any]] = {
    "mastry-classic": {
        "id": "mastry-classic",
        "name": "MAstry Classic ATS",
        "best_for": "Corporate, consulting, banking & strict ATS portals",
        "layout": "single-column",
        "ats_rating": "ATS-Optimal",
        "accent": "#061A48",
        "font": "'Georgia', 'Times New Roman', serif",
    },
    "modern-executive": {
        "id": "modern-executive",
        "name": "Modern Executive",
        "best_for": "Leadership, product, management & mid-level roles",
        "layout": "single-column",
        "ats_rating": "ATS-Friendly",
        "accent": "#075BCC",
        "font": "'Inter', 'Segoe UI', system-ui, sans-serif",
    },
    "tech-minimal": {
        "id": "tech-minimal",
        "name": "Tech Minimal",
        "best_for": "Software engineering, AI/ML, backend & DevOps roles",
        "layout": "single-column",
        "ats_rating": "ATS-Optimal",
        "accent": "#0F172A",
        "font": "'Inter', 'Segoe UI', system-ui, sans-serif",
    },
    "campus-fresher": {
        "id": "campus-fresher",
        "name": "Campus Fresher",
        "best_for": "B.Tech, BCA, MCA, B.Sc & MBA fresh graduates",
        "layout": "single-column",
        "ats_rating": "ATS-Optimal",
        "accent": "#047857",
        "font": "'Inter', 'Segoe UI', system-ui, sans-serif",
    },
    "academic-cv": {
        "id": "academic-cv",
        "name": "Academic & Research CV",
        "best_for": "Research labs, fellowships, M.Tech/PhD & life sciences",
        "layout": "single-column",
        "ats_rating": "ATS-Friendly",
        "accent": "#334155",
        "font": "'Georgia', 'Cambria', serif",
    },
    "compact-sidebar": {
        "id": "compact-sidebar",
        "name": "Compact Sidebar",
        "best_for": "Design, marketing, startups & portfolio submissions",
        "layout": "two-column",
        "ats_rating": "Visual / Modern",
        "accent": "#075BCC",
        "font": "'Inter', 'Segoe UI', system-ui, sans-serif",
    },
}


def resolve_template_id(template_name: str | None) -> str:
    clean = (template_name or "").strip().lower()
    if clean in RESUME_TEMPLATES:
        return clean
    if clean == "mastry-clean":
        return "mastry-classic"
    return "mastry-classic"


def list_resume_templates() -> list[dict[str, Any]]:
    return list(RESUME_TEMPLATES.values())


def _parse_markdown_sections(md: str) -> tuple[str, str, list[tuple[str, list[str]]]]:
    """Extract name, contact line, and (heading, lines) sections from tailored markdown."""
    lines = (md or "").replace("\r\n", "\n").splitlines()
    name = "Candidate Resume"
    contact = ""
    sections: list[tuple[str, list[str]]] = []
    cur_title: str | None = None
    cur_lines: list[str] = []

    for raw in lines:
        line = raw.strip()
        if not line:
            if cur_title is not None and cur_lines and cur_lines[-1] != "":
                cur_lines.append("")
            continue
        if line == "---":
            continue
        if line.startswith("# ") and name == "Candidate Resume":
            name = line[2:].strip()
            continue
        if line.startswith("## ") or line.startswith("### "):
            if cur_title is not None:
                sections.append((cur_title, cur_lines))
            cur_title = re.sub(r"^#{2,3}\s+", "", line).strip()
            cur_lines = []
            continue
        if cur_title is None and not contact:
            contact = line
            continue
        if cur_title is None:
            cur_title = "Profile"
            cur_lines = [line]
        else:
            cur_lines.append(line)

    if cur_title is not None:
        sections.append((cur_title, cur_lines))
    return name, contact, sections


def _render_section_body_html(lines: list[str]) -> str:
    out: list[str] = []
    bullets: list[str] = []

    def flush_bullets() -> None:
        if bullets:
            items = "".join(f"<li>{_inline_md_escape(b)}</li>" for b in bullets)
            out.append(f"<ul>{items}</ul>")
            bullets.clear()

    for ln in lines:
        if not ln:
            flush_bullets()
            continue
        if ln.startswith(("- ", "• ", "* ")):
            bullets.append(ln[2:].strip())
        else:
            flush_bullets()
            out.append(f"<p>{_inline_md_escape(ln)}</p>")
    flush_bullets()
    return "\n".join(out)


def _inline_md_escape(text: str) -> str:
    escaped = html.escape(text)
    escaped = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escaped)
    return escaped


def render_resume_html(markdown_content: str, template_name: str | None = None, title: str = "Resume") -> str:
    """Render a standalone, print-to-PDF ready HTML document using the selected template."""
    tid = resolve_template_id(template_name)
    tpl = RESUME_TEMPLATES[tid]
    name, contact, sections = _parse_markdown_sections(markdown_content)
    accent = tpl["accent"]
    font = tpl["font"]

    if tid == "compact-sidebar":
        sidebar_keys = ("skill", "education", "cert", "fact", "gap")
        side_secs = [s for s in sections if any(k in s[0].lower() for k in sidebar_keys)]
        main_secs = [s for s in sections if s not in side_secs]
        if not main_secs:
            main_secs, side_secs = sections, []
        side_html = "".join(
            f"<section class='sec'><h2>{html.escape(t)}</h2>{_render_section_body_html(ls)}</section>"
            for t, ls in side_secs
        )
        main_html = "".join(
            f"<section class='sec'><h2>{html.escape(t)}</h2>{_render_section_body_html(ls)}</section>"
            for t, ls in main_secs
        )
        body_markup = f"""
        <div class="sidebar-layout">
          <aside class="side">{side_html}</aside>
          <main class="main">{main_html}</main>
        </div>
        """
    else:
        body_markup = "".join(
            f"<section class='sec'><h2>{html.escape(t)}</h2>{_render_section_body_html(ls)}</section>"
            for t, ls in sections
        )

    header_style = (
        f"background:{accent};color:#fff;padding:24px 28px;border-radius:8px;margin-bottom:18px;"
        if tid in {"modern-executive", "compact-sidebar"}
        else f"border-bottom:3px solid {accent};padding-bottom:12px;margin-bottom:18px;"
    )
    contact_color = "#DCEBFF" if tid in {"modern-executive", "compact-sidebar"} else "#475569"
    h1_color = "#FFFFFF" if tid in {"modern-executive", "compact-sidebar"} else accent
    h2_extra = (
        f"background:#F1F5F9;padding:4px 10px;border-left:4px solid {accent};"
        if tid == "campus-fresher"
        else f"border-bottom:1px solid #CBD5E1;padding-bottom:3px;"
    )
    pill_badge = html.escape(tpl["name"])

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>{html.escape(title)} — {pill_badge}</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; font-family: {font}; line-height: 1.5; }}
  .sheet {{ max-width: 820px; margin: 0 auto; background: #ffffff; padding: 36px 40px; border: 1px solid #e2e8f0; border-radius: 10px; box-shadow: 0 2px 12px rgba(15,23,42,.05); }}
  header {{ {header_style} }}
  header h1 {{ margin: 0 0 6px 0; font-size: 26px; letter-spacing: -0.02em; color: {h1_color}; }}
  header .contact {{ margin: 0; font-size: 12.5px; color: {contact_color}; }}
  .sec {{ margin-bottom: 16px; }}
  .sec h2 {{ margin: 0 0 8px 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: {accent}; {h2_extra} }}
  .sec p {{ margin: 0 0 6px 0; font-size: 13px; white-space: pre-wrap; }}
  .sec ul {{ margin: 0 0 6px 0; padding-left: 18px; font-size: 13px; }}
  .sec li {{ margin-bottom: 4px; }}
  .sidebar-layout {{ display: grid; grid-template-columns: 240px 1fr; gap: 24px; }}
  .side {{ background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0; }}
  .footer-note {{ margin-top: 20px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 10.5px; color: #64748b; display: flex; justify-content: space-between; }}
  @media print {{
    body {{ background: #fff; padding: 0; }}
    .sheet {{ border: none; box-shadow: none; padding: 20px; max-width: 100%; }}
  }}
  @media (max-width: 680px) {{
    .sidebar-layout {{ grid-template-columns: 1fr; }}
    .sheet {{ padding: 20px; }}
  }}
</style>
</head>
<body>
  <article class="sheet">
    <header>
      <h1>{html.escape(name)}</h1>
      <p class="contact">{html.escape(contact)}</p>
    </header>
    {body_markup}
    <div class="footer-note">
      <span>Generated via MAstry AI Resume Studio · Template: {pill_badge}</span>
      <span>Verified candidate facts only — review before applying</span>
    </div>
  </article>
</body>
</html>"""
