"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BriefcaseBusiness,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { BrandLogo } from "@/components/BrandLogo";
import { FloatingAiButton } from "@/components/FloatingAiButton";
import { isAdminAccount, isRecruiterAccount } from "@/lib/api";

export function PlatformShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isRecruiter = isRecruiterAccount(user);
  const isAdmin = isAdminAccount(user);

  const workspaceHref = isAdmin
    ? "/admin"
    : isRecruiter
      ? "/recruiter"
      : "/dashboard";
  const workspaceLabel = isAdmin
    ? "Admin Console"
    : isRecruiter
      ? "Recruiter Hub"
      : "Student Hub";

  const navItems = [
    { href: "/jobs", label: "Verified Jobs", icon: BriefcaseBusiness },
    { href: "/opportunities", label: "Opportunities", icon: Compass },
    { href: "/community", label: "Community", icon: MessageSquareText },
    { href: "/ai", label: "MAstry AI", icon: Sparkles, highlight: true },
    ...(user ? [{ href: workspaceHref, label: workspaceLabel, icon: LayoutDashboard }] : []),
  ];

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    router.push("/");
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFE] text-[#111F3F]">
      <header className="sticky top-0 z-40 border-b border-[#DCE6F5] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <BrandLogo href="/" />
            <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[#EFF7FF] text-[#075BCC]"
                        : item.highlight
                          ? "text-[#061A48] hover:bg-[#EFF7FF] hover:text-[#075BCC]"
                          : "text-[#495A7A] hover:bg-slate-100 hover:text-[#061A48]"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${item.highlight ? "text-[#079BEA]" : ""}`} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-3">
            {loading ? (
              <div className="h-9 w-36 animate-pulse rounded-xl bg-slate-100" />
            ) : user ? (
              <>
                {!user.email_verified && (
                  <Link
                    href="/verify-email"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    Verify Email
                  </Link>
                )}
                <Link
                  href={workspaceHref}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1.5 text-xs font-semibold text-[#061A48] hover:border-[#075BCC]/40"
                >
                  {isAdmin ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-[#075BCC]" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5 text-[#079BEA]" />
                  )}
                  <span className="max-w-[140px] truncate">{user.full_name}</span>
                  <span className="rounded-md bg-[#061A48] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-white">
                    {isAdmin ? "Admin" : isRecruiter ? "Recruiter" : "Student"}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-[#061A48]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-[#061A48] hover:bg-slate-100"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="mastry-ribbon-gradient rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-xl border border-[#DCE6F5] p-2 text-[#061A48] md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#DCE6F5] bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-[#EFF7FF] text-[#075BCC]"
                        : "text-[#061A48] hover:bg-[#EFF7FF]"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#075BCC]" />
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-2 border-t border-slate-100 pt-3 flex flex-col gap-2">
                {user ? (
                  <>
                    <Link
                      href={workspaceHref}
                      onClick={() => setMobileOpen(false)}
                      className="mastry-ribbon-gradient flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-white shadow-sm"
                    >
                      {isAdmin ? <ShieldCheck className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                      Open {workspaceLabel}
                    </Link>
                    <div className="px-3 text-xs font-medium text-[#5A6B8C]">
                      Signed in as <strong className="text-[#061A48]">{user.full_name}</strong> ({isAdmin ? "Admin" : isRecruiter ? "Recruiter" : "Student"})
                    </div>
                    {!user.email_verified && (
                      <Link
                        href="/verify-email"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-sm font-semibold text-amber-800"
                      >
                        Verify Email
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-[#DCE6F5] py-2.5 text-center text-sm font-semibold text-[#061A48]"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setMobileOpen(false)}
                      className="mastry-ribbon-gradient rounded-xl py-2.5 text-center text-sm font-semibold text-white"
                    >
                      Get Started
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#DCE6F5] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
            <div className="flex flex-col gap-2.5 lg:col-span-5">
              <BrandLogo href="/" compact />
              <p className="max-w-sm text-xs leading-relaxed text-[#5A6B8C]">
                Verified talent launchpad for Students &amp; Recruiters — powered by one unified MAstry AI.
              </p>
            </div>
            <div className="lg:col-span-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#061A48]">Platform</p>
              <div className="mt-3 flex flex-col gap-2 text-xs font-semibold text-[#495A7A]">
                <Link href="/jobs" className="hover:text-[#075BCC]">Verified Jobs</Link>
                <Link href="/opportunities" className="hover:text-[#075BCC]">Opportunities</Link>
                <Link href="/community" className="hover:text-[#075BCC]">Community</Link>
                <Link href="/ai" className="hover:text-[#075BCC]">MAstry AI</Link>
                <Link href="/login" className="hover:text-[#075BCC]">Student Login</Link>
              </div>
            </div>
            <div className="lg:col-span-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#061A48]">Legal &amp; Trust</p>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-semibold text-[#495A7A]">
                <Link href="/policies" className="hover:text-[#075BCC]">Legal Center</Link>
                <Link href="/privacy" className="hover:text-[#075BCC]">Privacy Policy</Link>
                <Link href="/terms" className="hover:text-[#075BCC]">Terms of Service</Link>
                <Link href="/ai-policy" className="hover:text-[#075BCC]">AI Policy</Link>
                <Link href="/cookies" className="hover:text-[#075BCC]">Cookies</Link>
                <Link href="/community-guidelines" className="hover:text-[#075BCC]">Guidelines</Link>
                <Link href="/grievance" className="hover:text-[#075BCC]">Grievance</Link>
              </div>
            </div>
          </div>
          <div className="mt-8 border-t border-[#EDF2FA] pt-5 text-center text-[11px] text-[#5A6B8C] sm:text-left">
            © {new Date().getFullYear()} MAstry™. All rights reserved.
          </div>
        </div>
      </footer>
      <FloatingAiButton />
    </div>
  );
}
