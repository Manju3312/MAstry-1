"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Moon, Sparkles, Sun, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useTheme } from "@/components/Providers";

const NAV_LINKS = [
  { href: "/jobs", label: "Jobs" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/ai-career-agent", label: "AI Career Agent" },
  { href: "/communities", label: "Communities" },
  { href: "/for-employers", label: "For Employers" },
  { href: "/for-colleges", label: "For Colleges" },
  { href: "/pricing", label: "Pricing" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mastry-border)] bg-[var(--mastry-card)]/95 backdrop-blur-md">
      <div className="bg-gradient-to-r from-[#031B4E] via-[#0056C8] to-[#0297ED] px-4 py-1.5 text-center text-xs font-medium text-[#EBF2FF]">
        <span>MAstry™ Career Ecosystem — Verified opportunities, LangGraph Career Agent &amp; Peer Communities. </span>
        <Link href="/ai-career-agent" className="font-bold text-white underline decoration-[#7AD9FF] underline-offset-2 hover:text-[#EBF2FF]">
          Explore AI Agent →
        </Link>
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandLogo />
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#EBF2FF] font-bold text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]"
                    : "text-[var(--mastry-muted)] hover:bg-[#F5F8FF] hover:text-[#0056C8]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle theme"
            className="rounded-xl border border-[var(--mastry-border)] p-2 text-[var(--mastry-muted)] transition hover:bg-[#EBF2FF] hover:text-[#0056C8]"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link
            href="/login"
            className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-sm font-bold transition hover:border-[#0056C8] hover:bg-[#F5F8FF]"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#031B4E]"
          >
            <Sparkles size={15} /> Get Started
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
          aria-expanded={open}
          className="rounded-xl border border-[var(--mastry-border)] p-2 lg:hidden"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1.5">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`rounded-xl px-3 py-2 text-sm font-medium ${
                    active ? "bg-[#EBF2FF] font-bold text-[#0056C8]" : "text-[var(--mastry-muted)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 flex gap-2 border-t border-[var(--mastry-border)] pt-3">
              <Link href="/login" onClick={() => setOpen(false)} className="flex-1 rounded-xl border border-[var(--mastry-border)] py-2 text-center text-sm font-bold">
                Log in
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className="flex-1 rounded-xl bg-[#0056C8] py-2 text-center text-sm font-bold text-white">
                Get Started
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
