"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { label: "My Resumes", href: "/dashboard/resume" },
  { label: "Builder", href: "/dashboard/resume/builder" },
  { label: "Analyzer (ATS)", href: "/dashboard/resume/analyzer" },
];

export function ResumeTabs() {
  const pathname = usePathname();
  return (
    <div className="grid grid-cols-3 border-b border-[var(--mastry-border)] bg-[var(--mastry-card)] rounded-t-2xl overflow-hidden shadow-[var(--mastry-shadow-sm)]">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`border-b-2 py-3 text-center text-xs font-extrabold transition ${
              active
                ? "border-[#0056C8] bg-[#F5F8FF]/60 text-[#0056C8] dark:bg-[#132852]"
                : "border-transparent text-[var(--mastry-muted)] hover:text-[#0056C8]"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
