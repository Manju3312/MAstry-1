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
        "name": "MHAstry Classic ATS",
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
        if line.startswith("## "):
            if cur_title is not None:
                sections.append((cur_title, cur_lines))
            cur_title = line[3:].strip()
            cur_lines = []
            continue
        if line.startswith("### "):
            if cur_title is None:
                cur_title = "Details"
                cur_lines = [line]
            else:
                cur_lines.append(line)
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
        elif ln.startswith("### "):
            flush_bullets()
            out.append(f'<h3 class="subhdr">{_inline_md_escape(ln[4:].strip())}</h3>')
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
  .sec h3.subhdr {{ margin: 10px 0 3px 0; font-size: 13.5px; font-weight: 700; color: #0f172a; }}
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
      <span>Generated via MHAstry AI Resume Studio · Template: {pill_badge}</span>
      <span>Verified candidate facts only — review before applying</span>
    </div>
  </article>
</body>
</html>"""


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = (hex_color or "#061A48").lstrip("#")
    if len(h) != 6:
        return (6, 26, 72)
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _strip_md_bold(text: str) -> str:
    return re.sub(r"\*\*([^*]+)\*\*", r"\1", text or "")


def render_resume_pdf(markdown_content: str, template_name: str | None = None, title: str = "Resume") -> bytes:
    """Render a real, ATS-parseable vector A4 PDF matching the chosen MHAstry template."""
    import io
    import pymupdf

    tid = resolve_template_id(template_name)
    tpl = RESUME_TEMPLATES[tid]
    name, contact, sections = _parse_markdown_sections(markdown_content)
    accent = tpl["accent"]
    font_family = "serif" if tid in {"mastry-classic", "academic-cv"} else "sans-serif"

    # Build clean PDF-friendly CSS compatible with PyMuPDF Story engine.
    if tid == "compact-sidebar":
        # Single-column ordered flow with accent banner keeps PDF 100% ATS-parseable.
        header_css = f"background-color:{accent};color:#ffffff;padding:16px 20px;margin-bottom:14px;"
        h1_css = "color:#ffffff;font-size:20px;margin:0 0 4px 0;font-weight:bold;"
        contact_css = "color:#dcebff;font-size:9.5px;margin:0;"
    elif tid == "modern-executive":
        header_css = f"background-color:{accent};color:#ffffff;padding:16px 20px;margin-bottom:14px;"
        h1_css = "color:#ffffff;font-size:21px;margin:0 0 4px 0;font-weight:bold;"
        contact_css = "color:#dcebff;font-size:9.5px;margin:0;"
    else:
        header_css = f"border-bottom:2.5px solid {accent};padding-bottom:8px;margin-bottom:14px;"
        h1_css = f"color:{accent};font-size:21px;margin:0 0 4px 0;font-weight:bold;"
        contact_css = "color:#475569;font-size:9.5px;margin:0;"

    h2_css = (
        f"color:{accent};font-size:10.5px;font-weight:bold;text-transform:uppercase;"
        f"letter-spacing:0.6px;margin:12px 0 5px 0;padding:3px 6px;"
        + (f"background-color:#f1f5f9;border-left:3px solid {accent};" if tid == "campus-fresher" else f"border-bottom:1px solid #cbd5e1;")
    )

    body_sections = "".join(
        f"<h2>{html.escape(sec_title)}</h2>{_render_section_body_html(sec_lines)}"
        for sec_title, sec_lines in sections
    )

    story_html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
body {{ font-family: {font_family}; font-size: 9.8px; line-height: 1.42; color: #0f172a; margin: 0; }}
.hdr {{ {header_css} }}
h1 {{ {h1_css} }}
.contact {{ {contact_css} }}
h2 {{ {h2_css} }}
h3.subhdr {{ margin: 6px 0 2px 0; font-size: 10px; font-weight: bold; color: #0f172a; }}
p {{ margin: 0 0 4px 0; font-size: 9.6px; }}
ul {{ margin: 2px 0 5px 0; padding-left: 16px; }}
li {{ margin: 0 0 3px 0; font-size: 9.6px; }}
.meta {{ margin-top: 14px; border-top: 0.5px solid #cbd5e1; padding-top: 5px; font-size: 7.5px; color: #64748b; }}
</style></head>
<body>
<div class="hdr">
  <h1>{html.escape(name)}</h1>
  <p class="contact">{html.escape(contact)}</p>
</div>
{body_sections}
<p class="meta">MHAstry AI Resume Studio &middot; Template: {html.escape(tpl['name'])} &middot; Verified candidate facts only</p>
</body></html>"""

    buf = io.BytesIO()
    mediabox = pymupdf.paper_rect("a4")
    where = mediabox + (36, 36, -36, -36)
    story = pymupdf.Story(html=story_html)
    writer = pymupdf.DocumentWriter(buf)
    more = True
    page_guard = 0
    while more and page_guard < 12:
        dev = writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(dev)
        writer.end_page()
        page_guard += 1
    writer.close()
    pdf_bytes = buf.getvalue()
    if pdf_bytes.startswith(b"%PDF-"):
        return pdf_bytes

    # Fallback pure-text PDF (guaranteed valid PDF bytes)
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    plain = _strip_md_bold(markdown_content)
    page.insert_textbox(pymupdf.Rect(40, 40, 555, 800), f"{title}\n\n{plain}", fontsize=10, fontname="helv")
    out = doc.tobytes()
    doc.close()
    return out


def _add_xml_shading(paragraph, hex_fill: str) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    pPr = paragraph._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill.lstrip("#"))
    pPr.append(shd)


def _add_xml_bottom_border(paragraph, hex_color: str, sz: str = "12") -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    pPr = paragraph._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), sz)
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), hex_color.lstrip("#"))
    pBdr.append(bottom)
    pPr.append(pBdr)


def _add_rich_runs(paragraph, text: str, font_name: str, font_size_pt: float, color_rgb: tuple[int, int, int]) -> None:
    from docx.shared import Pt, RGBColor

    parts = re.split(r"(\*\*[^*]+\*\*)", text or "")
    for part in parts:
        if not part:
            continue
        is_bold = part.startswith("**") and part.endswith("**") and len(part) > 4
        run = paragraph.add_run(part[2:-2] if is_bold else part)
        run.bold = is_bold
        run.font.name = font_name
        run.font.size = Pt(font_size_pt)
        run.font.color.rgb = RGBColor(*color_rgb)


def render_resume_docx(markdown_content: str, template_name: str | None = None, title: str = "Resume") -> bytes:
    """Render a true, editable Microsoft Word (.docx) resume styled to the selected template."""
    import io
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Inches, Pt, RGBColor

    tid = resolve_template_id(template_name)
    tpl = RESUME_TEMPLATES[tid]
    name, contact, sections = _parse_markdown_sections(markdown_content)
    accent_hex = tpl["accent"]
    accent_rgb = _hex_to_rgb(accent_hex)
    body_rgb = (15, 23, 42)
    muted_rgb = (71, 85, 105)
    font_name = "Georgia" if tid in {"mastry-classic", "academic-cv"} else "Calibri"

    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.27)   # A4
    section.page_height = Inches(11.69)
    section.top_margin = Inches(0.55)
    section.bottom_margin = Inches(0.5)
    section.left_margin = Inches(0.6)
    section.right_margin = Inches(0.6)

    # Set default Normal style font
    normal = doc.styles["Normal"]
    normal.font.name = font_name
    normal.font.size = Pt(10)

    # Styled Header (shaded banner for executive/sidebar, clean underline rule for others)
    use_banner = tid in {"modern-executive", "compact-sidebar"}
    p_name = doc.add_paragraph()
    p_name.paragraph_format.space_before = Pt(0)
    p_name.paragraph_format.space_after = Pt(2)
    r_name = p_name.add_run(name)
    r_name.bold = True
    r_name.font.name = font_name
    r_name.font.size = Pt(20)
    r_name.font.color.rgb = RGBColor(255, 255, 255) if use_banner else RGBColor(*accent_rgb)
    if use_banner:
        _add_xml_shading(p_name, accent_hex)

    p_contact = doc.add_paragraph()
    p_contact.paragraph_format.space_before = Pt(0)
    p_contact.paragraph_format.space_after = Pt(10)
    r_contact = p_contact.add_run(contact)
    r_contact.font.name = font_name
    r_contact.font.size = Pt(9.5)
    r_contact.font.color.rgb = RGBColor(220, 235, 255) if use_banner else RGBColor(*muted_rgb)
    if use_banner:
        _add_xml_shading(p_contact, accent_hex)
    else:
        _add_xml_bottom_border(p_contact, accent_hex, sz="18")

    # Document Sections
    for sec_title, sec_lines in sections:
        p_h = doc.add_paragraph()
        p_h.paragraph_format.space_before = Pt(9)
        p_h.paragraph_format.space_after = Pt(4)
        p_h.paragraph_format.keep_with_next = True
        r_h = p_h.add_run(sec_title.upper())
        r_h.bold = True
        r_h.font.name = font_name
        r_h.font.size = Pt(10.5)
        r_h.font.color.rgb = RGBColor(*accent_rgb)
        if tid == "campus-fresher":
            _add_xml_shading(p_h, "#F1F5F9")
        _add_xml_bottom_border(p_h, "#CBD5E1" if tid != "campus-fresher" else accent_hex, sz="6")

        for ln in sec_lines:
            if not ln:
                continue
            if ln.startswith(("- ", "• ", "* ")):
                p_b = doc.add_paragraph(style="List Bullet")
                p_b.paragraph_format.space_before = Pt(0)
                p_b.paragraph_format.space_after = Pt(2)
                _add_rich_runs(p_b, ln[2:].strip(), font_name, 9.8, body_rgb)
            elif ln.startswith("### "):
                p_sub = doc.add_paragraph()
                p_sub.paragraph_format.space_before = Pt(5)
                p_sub.paragraph_format.space_after = Pt(2)
                p_sub.paragraph_format.keep_with_next = True
                r_sub = p_sub.add_run(_strip_md_bold(ln[4:].strip()))
                r_sub.bold = True
                r_sub.font.name = font_name
                r_sub.font.size = Pt(10.2)
                r_sub.font.color.rgb = RGBColor(*body_rgb)
            else:
                p_t = doc.add_paragraph()
                p_t.paragraph_format.space_before = Pt(0)
                p_t.paragraph_format.space_after = Pt(3)
                _add_rich_runs(p_t, ln, font_name, 9.8, body_rgb)

    # Subtle template footer
    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fr = footer_p.add_run(f"MHAstry AI Resume Studio · {tpl['name']} · Verified candidate facts only")
    fr.font.name = font_name
    fr.font.size = Pt(7.5)
    fr.font.color.rgb = RGBColor(100, 116, 139)

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
