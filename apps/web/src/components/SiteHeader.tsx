"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, LogOut, Menu, Moon, Sparkles, Sun, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useTheme } from "@/components/Providers";
import { apiFetch, clearSessionToken, getToken } from "@/lib/api";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const NAV_LINKS = [
  { href: "/jobs", label: "Jobs" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/ai-career-agent", label: "AI Career Agent" },
  { href: "/communities", label: "Communities" },
  { href: "/for-employers", label: "For Employers" },
  { href: "/for-colleges", label: "For Colleges" },
];

function homeForAccountType(accountType?: string): string {
  if (accountType === "admin") return "/admin";
  if (accountType === "institution") return "/campus/dashboard";
  if (accountType === "recruiter" || accountType === "employer") return "/recruiter/dashboard";
  return "/dashboard";
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState<{ full_name: string; account_type?: string } | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let alive = true;
    apiFetch<{ full_name: string; account_type?: string }>("/api/v1/auth/me")
      .then((u) => {
        if (alive) setSessionUser(u);
      })
      .catch(() => {
        if (alive) setSessionUser(null);
      });
    return () => {
      alive = false;
    };
  }, [pathname]);

  async function signOut() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    await getSupabaseBrowserClient()?.auth.signOut().catch(() => undefined);
    clearSessionToken();
    setSessionUser(null);
    setOpen(false);
    router.refresh();
  }

  const workspaceHref = homeForAccountType(sessionUser?.account_type);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mastry-border)] bg-[var(--mastry-card)]/95 backdrop-blur-md">
      <div className="bg-gradient-to-r from-[#031B4E] via-[#0056C8] to-[#0297ED] px-4 py-1.5 text-center text-xs font-medium text-[#EBF2FF]">
        <span>MAstry™ Career Ecosystem — Verified opportunities, LangGraph Career Agent &amp; Peer Communities. </span>
        <Link href="/ai-career-agent" className="font-bold text-white underline decoration-[#7AD9FF] underline-offset-2 hover:text-[#EBF2FF]">
          Explore AI Agent →
        </Link>
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandLogo />
        </Link>

        <nav aria-label="Main navigation" className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap shrink-0 rounded-xl px-2 py-1.5 text-xs font-semibold transition xl:px-3 xl:text-sm ${
                  active
                    ? "bg-[#EBF2FF] font-bold text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]"
                    : "text-[var(--mastry-text)]/80 hover:bg-[#F5F8FF] hover:text-[#0056C8] dark:text-[var(--mastry-muted)] dark:hover:bg-[#132852] dark:hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle theme"
            className="shrink-0 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[var(--mastry-text)] transition hover:border-[#0056C8] hover:bg-[#EBF2FF] hover:text-[#0056C8]"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {sessionUser ? (
            <>
              <Link
                href={workspaceHref}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#031B4E] xl:px-4 xl:text-sm"
              >
                <LayoutDashboard size={15} /> Workspace
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-xs font-bold text-[#D34E5B] transition hover:bg-[#D34E5B]/10 xl:text-sm"
              >
                <LogOut size={14} /> Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="shrink-0 whitespace-nowrap rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3.5 py-2 text-xs font-bold text-[var(--mastry-text)] transition hover:border-[#0056C8] hover:bg-[#F5F8FF] hover:text-[#0056C8] xl:px-4 xl:text-sm"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#031B4E] xl:px-4 xl:text-sm"
              >
                <Sparkles size={15} /> Get Started
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle theme"
            className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[var(--mastry-text)]"
          >
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
            aria-expanded={open}
            className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[var(--mastry-text)]"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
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
                  className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                    active
                      ? "bg-[#EBF2FF] font-bold text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]"
                      : "text-[var(--mastry-text)] hover:bg-[#F5F8FF]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 flex gap-2 border-t border-[var(--mastry-border)] pt-3">
              {sessionUser ? (
                <>
                  <Link
                    href={workspaceHref}
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-xl bg-[#0056C8] py-2 text-center text-sm font-bold text-white"
                  >
                    Open Workspace
                  </Link>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="flex-1 rounded-xl border border-[var(--mastry-border)] py-2 text-center text-sm font-bold text-[#D34E5B]"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] py-2 text-center text-sm font-bold text-[var(--mastry-text)]"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-xl bg-[#0056C8] py-2 text-center text-sm font-bold text-white"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
