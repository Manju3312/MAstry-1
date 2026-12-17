"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Bell,
  BookOpen,
  Bot,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useTheme } from "@/components/Providers";
import { apiFetch, clearSessionToken } from "@/lib/api";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export type WorkspaceArea = "student" | "recruiter" | "campus" | "admin";

interface NavItem {
  label: string;
  href: string;
  icon: any;
  secondary?: boolean;
}

const NAV_MAP: Record<WorkspaceArea, NavItem[]> = {
  student: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Find Jobs", href: "/dashboard/jobs", icon: Search },
    { label: "Opportunities", href: "/dashboard/opportunities", icon: Sparkles },
    { label: "AI Career Agent", href: "/dashboard/ai-agent", icon: Bot },
    { label: "Resume Center", href: "/dashboard/resume", icon: FileText },
    { label: "Applications", href: "/dashboard/applications", icon: ClipboardList },
    { label: "Community", href: "/community", icon: Users },
    { label: "Messages", href: "/messages", icon: MessageSquare },
    { label: "Career Growth", href: "/dashboard/growth", icon: TrendingUp },
    { label: "Mock Interviews", href: "/dashboard/interviews", icon: CalendarDays, secondary: true },
    { label: "Saved Jobs", href: "/dashboard/saved-jobs", icon: BriefcaseBusiness, secondary: true },
    { label: "Profile", href: "/dashboard/profile", icon: UserRound, secondary: true },
    { label: "Settings", href: "/dashboard/settings", icon: Settings },
  ],
  recruiter: [
    { label: "Dashboard", href: "/recruiter/dashboard", icon: LayoutDashboard },
    { label: "Jobs", href: "/recruiter/jobs", icon: BriefcaseBusiness },
    { label: "Applicants", href: "/recruiter/applicants", icon: Users },
    { label: "Hiring Pipeline", href: "/recruiter/pipeline", icon: TrendingUp },
    { label: "Analytics", href: "/recruiter/analytics", icon: BookOpen },
    { label: "Company Profile", href: "/recruiter/company", icon: Building2 },
    { label: "Team", href: "/recruiter/team", icon: UserRound },
    { label: "Post a Job", href: "/recruiter/jobs/create", icon: Plus, secondary: true },
    { label: "Interviews", href: "/recruiter/interviews", icon: CalendarDays, secondary: true },
    { label: "Settings", href: "/recruiter/settings", icon: Settings },
  ],
  campus: [
    { label: "Dashboard", href: "/campus/dashboard", icon: LayoutDashboard },
    { label: "Students", href: "/campus/students", icon: Users },
    { label: "Opportunities", href: "/campus/opportunities", icon: BriefcaseBusiness },
    { label: "Placements", href: "/campus/placements", icon: GraduationCap },
    { label: "Reports", href: "/campus/reports", icon: FileText },
    { label: "Community", href: "/campus/community", icon: MessageSquare },
    { label: "Settings", href: "/campus/settings", icon: Settings },
  ],
  admin: [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Verifications", href: "/admin/verification", icon: ShieldCheck },
    { label: "Organizations", href: "/admin/organizations", icon: Building2 },
    { label: "Job Moderation", href: "/admin/jobs", icon: BriefcaseBusiness },
    { label: "Users", href: "/admin/users", icon: Users },
    { label: "Communities", href: "/admin/communities", icon: MessageSquare },
    { label: "Moderation Queue", href: "/admin/moderation", icon: ClipboardList },
    { label: "Reports", href: "/admin/reports", icon: FileText },
    { label: "Subscriptions", href: "/admin/subscriptions", icon: Sparkles },
    { label: "Audit Logs", href: "/admin/audit-logs", icon: BookOpen },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ],
};

function resolveArea(accountType?: string): WorkspaceArea {
  if (accountType === "admin") return "admin";
  if (accountType === "institution") return "campus";
  if (accountType === "recruiter" || accountType === "employer") return "recruiter";
  return "student";
}

function areaHomeHref(area: WorkspaceArea): string {
  if (area === "admin") return "/admin";
  if (area === "campus") return "/campus/dashboard";
  if (area === "recruiter") return "/recruiter/dashboard";
  return "/dashboard";
}

function subBrandForArea(area: WorkspaceArea): string | undefined {
  if (area === "recruiter") return "Recruit";
  if (area === "campus") return "Campus";
  if (area === "admin") return "Admin";
  return undefined;
}

function searchConfigForArea(area: WorkspaceArea): { placeholder: string; route: string } {
  if (area === "recruiter") return { placeholder: "Search applicants, jobs, skills...", route: "/recruiter/applicants" };
  if (area === "campus") return { placeholder: "Search consented students or drives...", route: "/campus/students" };
  if (area === "admin") return { placeholder: "Search users, orgs, or reports...", route: "/admin/users" };
  return { placeholder: "Search jobs, internships, companies...", route: "/dashboard/jobs" };
}

function roleLabel(accountType?: string): string {
  if (accountType === "admin") return "Platform Admin";
  if (accountType === "institution") return "Placement Cell";
  if (accountType === "recruiter" || accountType === "employer") return "Recruiter Portal";
  return "Student Account";
}

function initialsFromName(name: string): string {
  const parts = (name || "M").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function WorkspaceShell({
  area,
  title,
  subtitle,
  children,
}: {
  area: WorkspaceArea;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  const searchRef = useRef<HTMLInputElement>(null);
  const [user, setUser] = useState<{ full_name: string; email: string; account_type?: string } | null>(null);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let alive = true;
    apiFetch<{ full_name: string; email: string; account_type?: string }>("/api/v1/auth/me")
      .then((u) => {
        if (alive) setUser(u);
      })
      .catch(() => router.replace("/login"))
      .finally(() => {
        if (alive) setChecking(false);
      });
    apiFetch<Array<{ read: boolean }>>("/api/v1/notifications")
      .then((rows) => {
        if (alive) setUnread(rows.filter((n) => !n.read).length);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [router]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function signOut() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    await getSupabaseBrowserClient()?.auth.signOut().catch(() => undefined);
    clearSessionToken();
    router.replace("/login");
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--mastry-bg)] text-sm font-medium text-[var(--mastry-muted)]">
        Loading MAstry™ workspace...
      </div>
    );
  }
  if (!user) return null;

  const userArea = resolveArea(user.account_type);
  const isSharedRoute = pathname.startsWith("/community") || pathname.startsWith("/messages");
  const effectiveArea = isSharedRoute ? userArea : area;
  const roleMismatch = !isSharedRoute && userArea !== area;
  const navItems = NAV_MAP[effectiveArea];
  const primaryNav = navItems.filter((item) => item.label !== "Settings" && !item.secondary);
  const secondaryNav = navItems.filter((item) => item.secondary);
  const settingsNav = navItems.find((item) => item.label === "Settings");
  const searchCfg = searchConfigForArea(effectiveArea);
  const notificationsHref =
    effectiveArea === "student" ? "/dashboard/notifications" : areaHomeHref(effectiveArea);

  function isActive(href: string): boolean {
    return (
      pathname === href ||
      (href !== "/dashboard" &&
        href !== "/admin" &&
        href !== "/recruiter/dashboard" &&
        href !== "/campus/dashboard" &&
        pathname.startsWith(href + "/"))
    );
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) {
      router.push(searchCfg.route);
      return;
    }
    router.push(`${searchCfg.route}?q=${encodeURIComponent(q)}`);
  }

  return (
    <div className="flex min-h-screen bg-[var(--mastry-bg)]">
      {open && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-[#031B4E]/35 backdrop-blur-[1px] lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[var(--mastry-border)] bg-[var(--mastry-card)] transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 py-4">
          <Link href="/">
            <BrandLogo subBrand={subBrandForArea(effectiveArea)} />
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-[var(--mastry-muted)] lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium transition ${
                  active
                    ? "bg-[#0056C8] font-semibold text-white shadow-sm"
                    : "text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </span>
                {item.href === "/messages" && unread > 0 && (
                  <span
                    className={`tabular-nums flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold ${
                      active ? "bg-white text-[#0056C8]" : "bg-[#0056C8] text-white"
                    }`}
                  >
                    {unread}
                  </span>
                )}
              </Link>
            );
          })}

          {secondaryNav.length > 0 && (
            <div className="mt-3 space-y-1 border-t border-[var(--mastry-border)] pt-3">
              {secondaryNav.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2 text-[13px] font-medium transition ${
                      active
                        ? "bg-[#0056C8] font-semibold text-white shadow-sm"
                        : "text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]"
                    }`}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        <div className="space-y-2 border-t border-[var(--mastry-border)] p-3">
          {settingsNav && (
            <Link
              href={settingsNav.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2 text-[13.5px] font-medium transition ${
                pathname === settingsNav.href
                  ? "bg-[#0056C8] font-semibold text-white"
                  : "text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]"
              }`}
            >
              <Settings size={16} />
              <span>Settings</span>
            </Link>
          )}

          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-2.5 dark:bg-[#0B1730]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#031B4E] to-[#0056C8] text-xs font-extrabold text-white">
              {initialsFromName(user.full_name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-extrabold text-[var(--mastry-text)]">{user.full_name}</div>
              <div className="truncate text-[11px] text-[var(--mastry-muted)]">{roleLabel(user.account_type)}</div>
            </div>
          </div>

          <div className="flex gap-2">
            <Link
              href="/"
              className="flex-1 whitespace-nowrap rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-2.5 py-1.5 text-center text-xs font-bold text-[var(--mastry-text)] hover:border-[#0056C8] hover:text-[#0056C8]"
            >
              Website
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#D34E5B]/25 bg-[var(--mastry-card)] px-2.5 py-1.5 text-xs font-bold text-[#D34E5B] hover:bg-[#D34E5B]/10"
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--mastry-border)] bg-[var(--mastry-card)]/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[var(--mastry-text)] lg:hidden"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight sm:text-[17px]">{title}</h1>
              {subtitle && <p className="hidden truncate text-xs text-[var(--mastry-muted)] sm:block">{subtitle}</p>}
            </div>
          </div>

          <form
            onSubmit={submitSearch}
            className="hidden max-w-md flex-1 items-center gap-2 rounded-full border border-[var(--mastry-border)] bg-[#F5F8FF] px-3.5 py-2 transition focus-within:border-[#0056C8] focus-within:bg-white dark:bg-[#0B1730] dark:focus-within:bg-[#0F1D3D] md:flex"
          >
            <Search size={15} className="shrink-0 text-[var(--mastry-muted)]" />
            <input
              ref={searchRef}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={searchCfg.placeholder}
              className="w-full bg-transparent text-xs text-[var(--mastry-text)] outline-none placeholder:text-[var(--mastry-muted)]"
            />
            <kbd className="rounded-md border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--mastry-muted)]">
              ⌘K
            </kbd>
          </form>

          <div className="flex shrink-0 items-center gap-2">
            {effectiveArea === "student" && (
              <Link
                href="/dashboard/ai-agent"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#031B4E]"
              >
                <Bot size={14} /> <span className="hidden sm:inline">AI Agent</span>
              </Link>
            )}
            {effectiveArea === "recruiter" && (
              <Link
                href="/recruiter/jobs/create"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#031B4E]"
              >
                <Plus size={14} /> <span className="hidden sm:inline">Post Job</span>
              </Link>
            )}
            {effectiveArea === "campus" && (
              <Link
                href="/campus/placements"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#031B4E]"
              >
                <GraduationCap size={14} /> <span className="hidden sm:inline">Drives</span>
              </Link>
            )}
            {effectiveArea === "admin" && (
              <Link
                href="/admin/verification"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0056C8] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#031B4E]"
              >
                <ShieldCheck size={14} /> <span className="hidden sm:inline">Review Queue</span>
              </Link>
            )}

            <Link
              href={notificationsHref}
              className="relative shrink-0 rounded-full border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[var(--mastry-text)] transition hover:border-[#0056C8] hover:bg-[#EBF2FF] hover:text-[#0056C8]"
              aria-label="Notifications"
            >
              <Bell size={16} />
              {unread > 0 && (
                <span className="tabular-nums absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#D34E5B] text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggle}
              aria-label="Toggle theme"
              className="shrink-0 rounded-full border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[var(--mastry-text)] transition hover:border-[#0056C8] hover:bg-[#EBF2FF] hover:text-[#0056C8]"
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <Link
              href={effectiveArea === "student" ? "/dashboard/profile" : areaHomeHref(effectiveArea)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#031B4E] to-[#0056C8] text-[11px] font-extrabold text-white shadow-sm"
              title={user.full_name}
            >
              {initialsFromName(user.full_name)}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {roleMismatch ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-[#C47A13]/30 bg-[var(--mastry-card)] p-6 text-center shadow-sm">
              <h2 className="text-base font-bold">Workspace Access Restricted</h2>
              <p className="mt-2 text-sm text-[var(--mastry-muted)]">
                This portal is for <span className="font-semibold">{area}</span> accounts. You are signed in as{" "}
                <span className="font-semibold">{user.account_type || "student"}</span>.
              </p>
              <Link
                href={areaHomeHref(userArea)}
                className="mt-4 inline-flex rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white hover:bg-[#031B4E]"
              >
                Open My {userArea} Workspace
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
