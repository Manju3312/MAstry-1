"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[#1E335C] bg-[#061A48] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-200">
        <span>{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-blue-100 hover:bg-white/10"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  // Pure React inline tokenizer: **bold**, `code`, *italic*, [label](url)
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\((?:https?:\/\/|\/(?!\/))[^)\s]+\))/g;
  let lastIndex = 0;
  let idx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(<strong key={key} className="font-bold text-[#061A48]">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="rounded bg-[#EFF7FF] px-1.5 py-0.5 font-mono text-[12px] text-[#075BCC]">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key} className="italic">{token.slice(1, -1)}</em>);
    } else if (token.startsWith("[")) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) {
        const href = m[2];
        const isExternal = href.startsWith("http://") || href.startsWith("https://");
        nodes.push(
          <a
            key={key}
            href={href}
            {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="font-semibold text-[#075BCC] underline hover:text-[#061A48]"
          >
            {m[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function isTableDivider(line: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

export function AiMarkdown({ content }: { content: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  let bIdx = 0;

  while (i < lines.length) {
    const startI = i;
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(<CodeBlock key={`code-${bIdx++}`} language={lang} code={codeLines.join("\n")} />);
      continue;
    }

    // Markdown table
    if (line.includes("|") && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${bIdx++}`} className="my-2.5 overflow-x-auto rounded-xl border border-[#DCE6F5]">
          <table className="min-w-full divide-y divide-[#DCE6F5] text-left text-xs">
            <thead className="bg-[#EFF7FF] text-[#061A48]">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 font-bold">
                    {renderInline(h, `th-${bIdx}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3FB] bg-white">
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {headers.map((_, ci) => (
                    <td key={ci} className="px-3 py-2 text-[#111F3F]">
                      {renderInline(r[ci] || "", `td-${bIdx}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Empty line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Headings (supports partial streaming headings like "### " safely, levels 1-6)
    const headingMatch = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const cls =
        level === 1
          ? "mt-3 mb-1 text-base font-extrabold text-[#061A48]"
          : level === 2
          ? "mt-2.5 mb-1 text-sm font-extrabold text-[#061A48]"
          : "mt-2 mb-0.5 text-xs font-bold uppercase tracking-wide text-[#075BCC]";
      if (headingText.trim()) {
        blocks.push(
          <div key={`h-${bIdx++}`} className={cls}>
            {renderInline(headingText, `hi-${bIdx}`)}
          </div>
        );
      }
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^\s*---+\s*$/.test(line)) {
      blocks.push(<hr key={`hr-${bIdx++}`} className="my-2 border-[#DCE6F5]" />);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith("> ")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        qLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${bIdx++}`}
          className="my-2 border-l-2 border-[#075BCC] bg-[#F8FAFE] px-3 py-1.5 text-xs text-[#495A7A]"
        >
          {renderInline(qLines.join(" "), `bqi-${bIdx}`)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${bIdx++}`} className="my-1.5 list-disc space-y-1 pl-5">
          {items.map((it, li) => (
            <li key={li}>{renderInline(it, `uli-${bIdx}-${li}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${bIdx++}`} className="my-1.5 list-decimal space-y-1 pl-5">
          {items.map((it, li) => (
            <li key={li}>{renderInline(it, `oli-${bIdx}-${li}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (consume consecutive plain lines)
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("```") &&
      !/^\s*(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !/^\s*---+\s*$/.test(lines[i]) &&
      !lines[i].trim().startsWith("> ") &&
      !(lines[i].includes("|") && i + 1 < lines.length && isTableDivider(lines[i + 1]))
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    // Safety invariant: always advance at least one line to prevent infinite render loops.
    if (i === startI) {
      if (line.trim()) {
        blocks.push(
          <p key={`p-${bIdx++}`} className="my-1 leading-relaxed">
            {renderInline(line, `pi-${bIdx}`)}
          </p>
        );
      }
      i += 1;
      continue;
    }
    blocks.push(
      <p key={`p-${bIdx++}`} className="my-1 leading-relaxed">
        {renderInline(pLines.join(" "), `pi-${bIdx}`)}
      </p>
    );
  }

  return <div className="space-y-0.5 text-sm text-[#111F3F]">{blocks}</div>;
}
