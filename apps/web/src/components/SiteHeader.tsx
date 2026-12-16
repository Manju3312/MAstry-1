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
      <div className="bg-[#071B4B] px-4 py-1.5 text-center text-xs font-medium text-[#DFF2FF]">
        <span>MAstry™ India Career Ecosystem — Verified opportunities, LangGraph Career Agent &amp; Peer Communities. </span>
        <Link href="/ai-career-agent" className="font-semibold text-white underline decoration-[#079BEA] underline-offset-2 hover:text-[#DFF2FF]">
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
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[var(--mastry-light-blue)] font-semibold text-[#075BCC] dark:text-[#66B2FF]"
                    : "text-[var(--mastry-muted)] hover:bg-[var(--mastry-light-blue)]/60 hover:text-[var(--mastry-text)]"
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
            className="rounded-xl border border-[var(--mastry-border)] p-2 text-[var(--mastry-muted)] transition-colors duration-150 hover:bg-[var(--mastry-light-blue)]"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link
            href="/login"
            className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-sm font-semibold transition-colors duration-150 hover:border-[#075BCC] hover:bg-[var(--mastry-light-blue)]"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-transform duration-150 hover:bg-[#071B4B] active:scale-[0.98]"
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
                    active ? "bg-[var(--mastry-light-blue)] font-semibold text-[#075BCC]" : "text-[var(--mastry-text)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-3 flex items-center gap-2 border-t border-[var(--mastry-border)] pt-3">
              <button
                type="button"
                onClick={toggle}
                aria-label="Toggle theme"
                className="rounded-xl border border-[var(--mastry-border)] p-2.5 text-[var(--mastry-muted)]"
              >
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <Link href="/login" onClick={() => setOpen(false)} className="flex-1 rounded-xl border border-[var(--mastry-border)] py-2 text-center text-sm font-semibold">
                Log in
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className="flex-1 rounded-xl bg-[#075BCC] py-2 text-center text-sm font-semibold text-white">
                Get Started
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
