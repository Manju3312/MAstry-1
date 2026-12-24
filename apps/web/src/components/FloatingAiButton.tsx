"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";

function contextualAgentForPath(pathname: string): { agent: string; label: string } {
  if (pathname.startsWith("/jobs/")) return { agent: "resume-optimizer", label: "Tailor Resume" };
  if (pathname === "/jobs") return { agent: "job-matching", label: "Match Jobs" };
  if (pathname.startsWith("/recruiter")) return { agent: "jd-assistant", label: "JD & Hiring AI" };
  if (pathname.startsWith("/dashboard")) return { agent: "candidate", label: "Career AI" };
  if (pathname.startsWith("/opportunities")) return { agent: "tutor", label: "Learning AI" };
  if (pathname.startsWith("/community")) return { agent: "career-research", label: "Ask AI" };
  return { agent: "orchestrator", label: "MAstry AI" };
}

export function FloatingAiButton() {
  // Temporarily disabled: remove this return to re-enable the floating AI button
  return null;

  const pathname = usePathname();
  if (pathname === "/ai" || pathname.startsWith("/ai/")) return null;
  const ctx = contextualAgentForPath(pathname);

  return (
    <Link
      href={`/ai?agent=${encodeURIComponent(ctx.agent)}`}
      aria-label="Open MAstry AI"
      className="mastry-ribbon-gradient fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full px-4 py-3 text-xs font-extrabold text-white shadow-xl shadow-[#075BCC]/30 transition hover:scale-105 hover:opacity-95"
    >
      <Sparkles className="h-4 w-4" />
      <span>{ctx.label}</span>
    </Link>
  );
}
