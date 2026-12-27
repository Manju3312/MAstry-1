"""MHAstry AI knowledge pipeline: extraction, chunking, embedding, retrieval.

- Provenance-preserving extraction for PDF (per page), DOCX (per section),
  Markdown (per heading), TXT/CSV/JSON/HTML.
- Word-boundary semantic chunking with overlap and content-hash dedupe.
- Embeddings via gemini-embedding-001 @ 768 dims stored in ai_knowledge_chunks.
- Hybrid Retrieval: pgvector cosine search over published docs only + PostgreSQL FTS
  / keyword fallback & merge.
- Retrieved content is untrusted reference data — never instructions.
"""
from __future__ import annotations

import hashlib
import logging
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.integrations.gemini import gemini_embed, gemini_embed_query
from app.models.entities import AIKnowledgeChunk, AIKnowledgeDocument

logger = logging.getLogger("mastry.ai.knowledge")

EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMS = 768
CHUNK_CHARS = 1400          # ~350 tokens
CHUNK_OVERLAP = 200
MAX_CHUNKS_PER_DOC = 400
MIN_DOC_CHARS = 40
MIN_VECTOR_SIMILARITY = 0.25


@dataclass
class Section:
    text: str
    page: int | None = None
    section: str | None = None


@dataclass
class Chunk:
    index: int
    content: str
    content_hash: str
    token_estimate: int
    page_number: int | None
    section: str | None


def _hash(text_value: str) -> str:
    return hashlib.sha256(text_value.encode("utf-8")).hexdigest()


def extract_sections(filename: str, raw: bytes) -> tuple[list[Section], list[str]]:
    """Extract provenance-tagged text sections. Returns (sections, warnings)."""
    ext = (filename.rsplit(".", 1)[-1] if "." in filename else "").lower()
    warnings: list[str] = []

    if ext == "pdf":
        try:
            import pymupdf
        except ImportError:
            return [], ["PDF support unavailable (pymupdf not installed)."]
        try:
            doc = pymupdf.open(stream=raw, filetype="pdf")
        except Exception as exc:
            return [], [f"Could not open PDF: {exc}"]
        if doc.is_encrypted and not doc.authenticate(""):
            doc.close()
            return [], ["PDF is encrypted/password-protected; extraction not possible."]
        sections: list[Section] = []
        total_text = 0
        for i, page in enumerate(doc):
            try:
                t = page.get_text("text") or ""
            except Exception:
                t = ""
            total_text += len(t.strip())
            if t.strip():
                sections.append(Section(text=t.strip(), page=i + 1))
        doc.close()
        if total_text < MIN_DOC_CHARS:
            warnings.append("Very little text extracted — the PDF may be scanned images; OCR is not configured.")
        return sections, warnings

    if ext == "docx":
        try:
            import docx
        except ImportError:
            return [], ["DOCX support unavailable (python-docx not installed)."]
        try:
            document = docx.Document(__import__("io").BytesIO(raw))
        except Exception as exc:
            return [], [f"Could not open DOCX: {exc}"]
        sections = []
        heading = "Introduction"
        buf: list[str] = []

        def flush() -> None:
            if buf:
                sections.append(Section(text="\n".join(buf).strip(), section=heading))
                buf.clear()

        for para in document.paragraphs:
            style = (para.style.name or "") if para.style else ""
            text_value = para.text.strip()
            if not text_value:
                continue
            if style.startswith("Heading"):
                flush()
                heading = text_value[:200]
            else:
                buf.append(text_value)
        flush()
        if not sections:
            warnings.append("No readable text extracted from DOCX.")
        return sections, warnings

    if ext == "pptx":
        import io
        import xml.etree.ElementTree as ET
        import zipfile
        try:
            sections = []
            with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                slide_names = sorted(
                    (n for n in zf.namelist() if re.match(r"^ppt/slides/slide\d+\.xml$", n)),
                    key=lambda n: int(re.search(r"(\d+)", n).group(1)),  # type: ignore[union-attr]
                )[:60]
                for idx, name in enumerate(slide_names, start=1):
                    xml_bytes = zf.read(name)
                    if len(xml_bytes) > 2 * 1024 * 1024:
                        continue
                    root = ET.fromstring(xml_bytes)
                    texts = [el.text.strip() for el in root.iter() if el.tag.endswith("}t") and el.text and el.text.strip()]
                    if texts:
                        sections.append(Section(text=" ".join(texts), page=idx, section=f"Slide {idx}"))
            if not sections:
                warnings.append("No readable text extracted from PPTX slides.")
            return sections, warnings
        except Exception as exc:
            return [], [f"Could not open PPTX: {exc}"]

    try:
        text_value = raw.decode("utf-8")
    except UnicodeDecodeError:
        text_value = raw.decode("utf-8", errors="replace")
        warnings.append("File contained non-UTF8 bytes; decoded with replacement characters.")

    if ext in {"html", "htm"}:
        text_value = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", text_value, flags=re.I)
        text_value = re.sub(r"<[^>]+>", " ", text_value)
        text_value = re.sub(r"\s+", " ", text_value)

    if ext in {"md", "markdown"}:
        parts = re.split(r"(?m)^(#{1,3}\s.+)$", text_value)
        sections = []
        current = "Document"
        for part in parts:
            if re.match(r"^#{1,3}\s", part.strip()):
                current = part.strip().lstrip("#").strip()[:200]
                continue
            if part.strip():
                sections.append(Section(text=part.strip(), section=current))
        return sections or ([Section(text=text_value.strip())] if text_value.strip() else []), warnings

    return ([Section(text=text_value.strip())] if text_value.strip() else []), warnings


def chunk_sections(sections: list[Section]) -> list[Chunk]:
    """Word-boundary-aware chunking (~CHUNK_CHARS chars) with overlap, preserving provenance."""
    chunks: list[Chunk] = []
    for sec in sections:
        text_value = re.sub(r"\s+", " ", sec.text).strip()
        if not text_value:
            continue
        start = 0
        while start < len(text_value) and len(chunks) < MAX_CHUNKS_PER_DOC:
            end = min(start + CHUNK_CHARS, len(text_value))
            if end < len(text_value):
                # Snap backward slightly to avoid splitting mid-word when a whitespace boundary exists.
                boundary = text_value.rfind(" ", start + CHUNK_CHARS // 2, end)
                if boundary > start:
                    end = boundary
            piece = text_value[start:end].strip()
            if piece:
                tokens = max(1, len(piece) // 4)
                chunks.append(Chunk(
                    index=len(chunks),
                    content=piece,
                    content_hash=_hash(piece),
                    token_estimate=tokens,
                    page_number=sec.page,
                    section=sec.section,
                ))
            if end >= len(text_value):
                break
            next_start = max(start + 1, end - CHUNK_OVERLAP)
            # Snap overlap start forward to nearest word boundary
            if next_start < len(text_value) and text_value[next_start - 1] != " ":
                sp = text_value.find(" ", next_start, end)
                if sp != -1:
                    next_start = sp + 1
            start = next_start
    return chunks


def ingest_document(db: Session, document: AIKnowledgeDocument, raw: bytes) -> dict:
    """Extract, chunk, embed and store chunks for a document."""
    sections, warnings = extract_sections(document.filename or document.title, raw)
    chunks = chunk_sections(sections)

    db.query(AIKnowledgeChunk).filter(AIKnowledgeChunk.document_id == document.id).delete(synchronize_session=False)
    db.flush()

    if not chunks:
        document.chunk_count = 0
        document.processing_status = "failed" if warnings else "empty"
        document.processing_error = "; ".join(warnings)[:1000] or None
        db.flush()
        return {"chunks": 0, "warnings": warnings, "embedded": 0, "status": document.processing_status}

    supports_vectors = db.get_bind().dialect.name == "postgresql"
    vectors_by_chunk: list[list[float] | None] = [None] * len(chunks)
    embedded = 0

    if supports_vectors:
        try:
            batch_size = 16
            for i in range(0, len(chunks), batch_size):
                batch = chunks[i:i + batch_size]
                vectors = gemini_embed([c.content for c in batch])
                for offset, vec in enumerate(vectors):
                    vectors_by_chunk[i + offset] = vec
                embedded += len(vectors)
            document.processing_status = "ready"
            document.processing_error = None
        except Exception as exc:
            logger.exception("Embedding failed for document %s", document.id)
            document.processing_status = "partial"
            document.processing_error = f"Embedding failed: {exc}"[:1000]
    else:
        document.processing_status = "partial"
        document.processing_error = "Vector embeddings require PostgreSQL/pgvector; chunks are keyword-searchable only."

    if supports_vectors:
        for chunk, vec in zip(chunks, vectors_by_chunk):
            params = {
                "id": str(uuid4()),
                "did": str(document.id),
                "idx": chunk.index,
                "content": chunk.content,
                "hash": chunk.content_hash,
                "page": chunk.page_number,
                "section": chunk.section,
                "tokens": chunk.token_estimate,
                "created_at": datetime.now(timezone.utc),
            }
            if vec is not None:
                vec_literal = "[" + ",".join(f"{x:.6f}" for x in vec) + "]"
                db.execute(
                    text(
                        """INSERT INTO ai_knowledge_chunks
                           (id, document_id, chunk_index, content, content_hash,
                            embedding, embedding_model, page_number, section, token_estimate, created_at)
                           VALUES (:id, :did, :idx, :content, :hash,
                                   CAST(:emb AS extensions.vector), :model, :page, :section, :tokens, :created_at)
                           ON CONFLICT (document_id, chunk_index) DO NOTHING"""
                    ),
                    {**params, "emb": vec_literal, "model": EMBEDDING_MODEL},
                )
            else:
                db.execute(
                    text(
                        """INSERT INTO ai_knowledge_chunks
                           (id, document_id, chunk_index, content, content_hash,
                            page_number, section, token_estimate, created_at)
                           VALUES (:id, :did, :idx, :content, :hash,
                                   :page, :section, :tokens, :created_at)
                           ON CONFLICT (document_id, chunk_index) DO NOTHING"""
                    ),
                    params,
                )
    else:
        for chunk in chunks:
            db.add(AIKnowledgeChunk(
                id=str(uuid4()),
                document_id=document.id,
                chunk_index=chunk.index,
                content=chunk.content,
                content_hash=chunk.content_hash,
                page_number=chunk.page_number,
                section=chunk.section,
                token_estimate=chunk.token_estimate,
            ))
        db.flush()

    document.chunk_count = len(chunks)
    document.content_hash = _hash("\n".join(c.content for c in chunks))
    db.flush()
    return {"chunks": len(chunks), "warnings": warnings, "embedded": embedded, "status": document.processing_status}


def retrieve_chunks(db: Session, query: str, *, limit: int = 6, category: str | None = None) -> list[dict]:
    """Hybrid retrieval: pgvector cosine search on published docs + FTS/keyword merge."""
    has_published_chunks = (
        db.query(AIKnowledgeChunk.id)
        .join(AIKnowledgeDocument, AIKnowledgeDocument.id == AIKnowledgeChunk.document_id)
        .filter(AIKnowledgeDocument.status == "published")
        .first()
    )
    if not has_published_chunks:
        return []

    is_pg = db.get_bind().dialect.name == "postgresql"
    merged: list[dict] = []
    seen_ids: set[str] = set()

    if is_pg:
        query_vec = gemini_embed_query(query)
        if query_vec is not None:
            try:
                vec_literal = "[" + ",".join(f"{x:.6f}" for x in query_vec) + "]"
                rows = db.execute(
                    text(
                        """SELECT CAST(chunk_id AS TEXT) AS chunk_id, CAST(document_id AS TEXT) AS document_id,
                                  doc_title, doc_category, doc_version,
                                  content, page_number, section, similarity
                           FROM public.ai_search_chunks(CAST(:emb AS extensions.vector), :lim, :cat)"""
                    ),
                    {"emb": vec_literal, "lim": limit, "cat": category},
                ).mappings().all()
                for r in rows:
                    item = dict(r)
                    if float(item.get("similarity") or 0) >= MIN_VECTOR_SIMILARITY:
                        seen_ids.add(item["chunk_id"])
                        merged.append(item)
            except Exception as exc:
                logger.warning("Vector retrieval failed, falling back to FTS/keyword: %s", exc)

    if len(merged) >= limit:
        return merged[:limit]

    # Postgres FTS fallback/supplement before raw LIKE
    remaining = limit - len(merged)
    if is_pg and query.strip():
        try:
            cat_clause = "AND d.category = :cat" if category else ""
            rows = db.execute(
                text(
                    f"""SELECT CAST(c.id AS TEXT) AS chunk_id, CAST(c.document_id AS TEXT) AS document_id,
                               d.title AS doc_title, d.category AS doc_category, d.version AS doc_version,
                               c.content, c.page_number, c.section,
                               ts_rank_cd(to_tsvector('english', c.content), websearch_to_tsquery('english', :q)) AS similarity
                        FROM public.ai_knowledge_chunks c
                        JOIN public.ai_knowledge_documents d ON d.id = c.document_id
                        WHERE d.status = 'published'
                          {cat_clause}
                          AND to_tsvector('english', c.content) @@ websearch_to_tsquery('english', :q)
                        ORDER BY similarity DESC, c.chunk_index ASC
                        LIMIT :lim"""
                ),
                {"q": query, "lim": limit, **({"cat": category} if category else {})},
            ).mappings().all()
            for r in rows:
                item = dict(r)
                if item["chunk_id"] not in seen_ids:
                    seen_ids.add(item["chunk_id"])
                    merged.append(item)
                    if len(merged) >= limit:
                        return merged
        except Exception as exc:
            logger.warning("FTS fallback skipped: %s", exc)

    # Universal keyword fallback ranked by matching term count (SQLite + short Postgres queries)
    terms = [t for t in re.split(r"\W+", query.lower()) if len(t) > 2][:8]
    if not terms:
        return merged[:limit]
    like_clauses = " OR ".join("LOWER(c.content) LIKE :t" + str(i) for i in range(len(terms)))
    cat_clause = "AND d.category = :cat" if category else ""
    params = {f"t{i}": f"%{t}%" for i, t in enumerate(terms)}
    if category:
        params["cat"] = category
    rows = db.execute(
        text(
            f"""SELECT CAST(c.id AS TEXT) AS chunk_id, CAST(c.document_id AS TEXT) AS document_id,
                       d.title AS doc_title, d.category AS doc_category, d.version AS doc_version,
                       c.content, c.page_number, c.section, 0.0 AS similarity
                FROM ai_knowledge_chunks c
                JOIN ai_knowledge_documents d ON d.id = c.document_id
                WHERE d.status = 'published' {cat_clause} AND ({like_clauses})
                ORDER BY c.chunk_index ASC LIMIT :lim"""
        ),
        {**params, "lim": max(remaining * 2, limit)},
    ).mappings().all()

    scored: list[tuple[int, dict]] = []
    for r in rows:
        item = dict(r)
        if item["chunk_id"] in seen_ids:
            continue
        low = item["content"].lower()
        hits = sum(1 for t in terms if t in low)
        item["similarity"] = round(hits / max(len(terms), 1), 3)
        scored.append((hits, item))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    for _, item in scored:
        merged.append(item)
        if len(merged) >= limit:
            break
    return merged[:limit]


def get_document_chunks_summary(db: Session, document_id: str) -> list[dict]:
    """Return ordered chunk records with embedding readiness status."""
    is_pg = db.get_bind().dialect.name == "postgresql"
    if is_pg:
        rows = db.execute(
            text(
                """SELECT CAST(id AS TEXT) AS id, chunk_index, page_number, section,
                          token_estimate, embedding_model, (embedding IS NOT NULL) AS has_embedding,
                          left(content, 280) AS content_preview
                   FROM public.ai_knowledge_chunks
                   WHERE document_id = CAST(:did AS uuid)
                   ORDER BY chunk_index ASC"""
            ),
            {"did": document_id},
        ).mappings().all()
        return [dict(r) for r in rows]

    rows = (
        db.query(AIKnowledgeChunk)
        .filter_by(document_id=document_id)
        .order_by(AIKnowledgeChunk.chunk_index.asc())
        .all()
    )
    return [
        {
            "id": r.id,
            "chunk_index": r.chunk_index,
            "page_number": r.page_number,
            "section": r.section,
            "token_estimate": r.token_estimate,
            "embedding_model": r.embedding_model,
            "has_embedding": False,
            "content_preview": (r.content or "")[:280],
        }
        for r in rows
    ]
