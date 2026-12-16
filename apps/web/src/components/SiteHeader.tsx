"use client";

import Link from "next/link";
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
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mastry-border)] bg-[var(--mastry-card)]/95 backdrop-blur">
      <div className="bg-[#071B4B] px-4 py-1.5 text-center text-xs font-medium text-[#DFF2FF]">
        MAstry™ India Career Ecosystem — Verified opportunities, LangGraph Career Agent &amp; Peer Communities.{" "}
        <Link href="/ai-career-agent" className="underline font-semibold text-white">Explore AI Agent</Link>
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandLogo />
        </Link>

        <nav className="hidden items-center gap-5 lg:flex">
          {NAV_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="text-sm font-medium text-[var(--mastry-muted)] transition hover:text-[#075BCC]">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle theme"
            className="rounded-xl border border-[var(--mastry-border)] p-2 text-[var(--mastry-muted)] hover:bg-[var(--mastry-light-blue)]"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link href="/login" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-sm font-semibold hover:bg-[var(--mastry-light-blue)]">
            Log in
          </Link>
          <Link href="/signup" className="inline-flex items-center gap-1.5 rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#071B4B]">
            <Sparkles size={15} /> Get Started
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
          className="rounded-xl border border-[var(--mastry-border)] p-2 lg:hidden"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-3">
            {NAV_LINKS.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="text-sm font-medium">
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-2">
              <Link href="/login" className="flex-1 rounded-xl border border-[var(--mastry-border)] py-2 text-center text-sm font-semibold">Log in</Link>
              <Link href="/signup" className="flex-1 rounded-xl bg-[#075BCC] py-2 text-center text-sm font-semibold text-white">Get Started</Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
