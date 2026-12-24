"""Advanced RAG Knowledge Engine: hybrid retrieval, reranking, compression, and safety framing."""
from __future__ import annotations

import re
from typing import Any

from sqlalchemy.orm import Session

from app.services.ai_knowledge import retrieve_chunks
from app.services.ai.safety_engine import sanitize_untrusted_text
from app.services.ai.token_manager import truncate_to_tokens

LOW_CONFIDENCE_SIMILARITY = 0.45
KNOWLEDGE_DOC_LIMIT = 4
KNOWLEDGE_CHARS_PER_DOC = 1600


def _lexical_overlap_score(query: str, content: str) -> float:
    q_terms = {t for t in re.split(r"\W+", (query or "").lower()) if len(t) > 2}
    if not q_terms:
        return 0.0
    c_low = (content or "").lower()
    hits = sum(1 for t in q_terms if t in c_low)
    return hits / len(q_terms)


def rerank_hits(query: str, hits: list[dict[str, Any]], *, use_neural: bool = True) -> list[dict[str, Any]]:
    """Hybrid reranker: uses Cohere neural cross-encoder when available, else deterministic blend."""
    if not hits:
        return []
    if use_neural and len(hits) > 1:
        try:
            from app.integrations.cohere_client import cohere_configured, cohere_rerank
            if cohere_configured():
                docs = [f"{h.get('doc_title', '')}\n{h.get('section', '')}\n{h.get('content', '')}" for h in hits]
                ranked = cohere_rerank(query, docs, top_n=len(hits))
                if ranked:
                    out: list[dict[str, Any]] = []
                    seen_idx: set[int] = set()
                    for entry in ranked:
                        idx = int(entry.get("index", -1))
                        if 0 <= idx < len(hits) and idx not in seen_idx:
                            seen_idx.add(idx)
                            h = hits[idx]
                            nscore = float(entry.get("relevance_score") or 0.0)
                            vec_sim = float(h.get("similarity") or 0.0)
                            out.append({**h, "rerank_score": round(0.75 * nscore + 0.25 * vec_sim, 4), "reranker": "cohere"})
                    if out:
                        return out
        except Exception:
            pass

    scored: list[tuple[float, dict[str, Any]]] = []
    for h in hits:
        vec_sim = float(h.get("similarity") or 0.0)
        lex_sim = _lexical_overlap_score(query, h.get("content") or "")
        blended = 0.72 * vec_sim + 0.28 * lex_sim
        item = {**h, "rerank_score": round(blended, 4)}
        scored.append((blended, item))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored]


def retrieve_context(
    db: Session,
    query: str,
    *,
    limit: int = KNOWLEDGE_DOC_LIMIT,
    category: str | None = None,
    max_tokens: int = 2200,
) -> dict[str, Any]:
    """Retrieve, rerank, sanitize, and compress published knowledge chunks with provenance."""
    raw_hits = retrieve_chunks(db, query, limit=limit * 2, category=category)
    if not raw_hits:
        return {
            "context_text": "",
            "sources": [],
            "low_confidence": False,
            "insufficient_evidence": True,
        }

    ranked = rerank_hits(query, raw_hits)
    top_sim = max(float(h.get("similarity") or 0.0) for h in ranked)
    low_confidence = top_sim < LOW_CONFIDENCE_SIMILARITY

    by_doc: dict[str, list[dict[str, Any]]] = {}
    for h in ranked:
        by_doc.setdefault(h["document_id"], []).append(h)

    snippets: list[str] = []
    sources: list[dict[str, Any]] = []
    for doc_id, doc_hits in list(by_doc.items())[:limit]:
        first = doc_hits[0]
        prov_parts: list[str] = []
        for h in doc_hits[:2]:
            loc = f"p.{h['page_number']}" if h.get("page_number") else (h.get("section") or "")
            safe_chunk = sanitize_untrusted_text(h.get("content") or "")[: KNOWLEDGE_CHARS_PER_DOC // 2]
            prov_parts.append(f"[{loc}] {safe_chunk}" if loc else safe_chunk)
        body = "\n".join(prov_parts)
        snippets.append(
            f"### {first['doc_title']} (category: {first['doc_category']}, v{first['doc_version']})\n{body}"
        )
        sources.append({
            "title": first["doc_title"],
            "category": first["doc_category"],
            "document_id": doc_id,
            "version": first["doc_version"],
            "page": first.get("page_number"),
            "section": first.get("section"),
            "similarity": round(float(first.get("similarity") or 0), 3),
            "rerank_score": first.get("rerank_score"),
        })

    context_text = truncate_to_tokens("\n\n".join(snippets), max_tokens)
    return {
        "context_text": context_text,
        "sources": sources,
        "low_confidence": low_confidence,
        "insufficient_evidence": len(sources) == 0 or top_sim < 0.25,
    }
