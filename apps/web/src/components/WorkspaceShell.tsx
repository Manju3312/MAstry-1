"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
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

export type WorkspaceArea = "student" | "recruiter" | "campus" | "admin";

const NAV_MAP: Record<WorkspaceArea, Array<{ label: string; href: string; icon: any }>> = {
  student: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Find Jobs", href: "/dashboard/jobs", icon: Search },
    { label: "AI Career Agent", href: "/dashboard/ai-agent", icon: Bot },
    { label: "Resume Center", href: "/dashboard/resume", icon: FileText },
    { label: "Applications", href: "/dashboard/applications", icon: ClipboardList },
    { label: "Opportunities", href: "/dashboard/opportunities", icon: Sparkles },
    { label: "Saved Jobs", href: "/dashboard/saved-jobs", icon: BriefcaseBusiness },
    { label: "Mock Interviews", href: "/dashboard/interviews", icon: CalendarDays },
    { label: "Career Growth", href: "/dashboard/growth", icon: TrendingUp },
    { label: "Communities", href: "/community", icon: Users },
    { label: "Messages", href: "/messages", icon: MessageSquare },
    { label: "Profile", href: "/dashboard/profile", icon: UserRound },
    { label: "Settings", href: "/dashboard/settings", icon: Settings },
  ],
  recruiter: [
    { label: "Hiring Overview", href: "/recruiter/dashboard", icon: LayoutDashboard },
    { label: "Post a Job", href: "/recruiter/jobs/create", icon: BriefcaseBusiness },
    { label: "My Jobs", href: "/recruiter/jobs", icon: ClipboardList },
    { label: "Applicants", href: "/recruiter/applicants", icon: Users },
    { label: "Pipeline", href: "/recruiter/pipeline", icon: TrendingUp },
    { label: "Interviews", href: "/recruiter/interviews", icon: CalendarDays },
    { label: "Company", href: "/recruiter/company", icon: Building2 },
    { label: "Analytics", href: "/recruiter/analytics", icon: BookOpen },
    { label: "Team & Settings", href: "/recruiter/settings", icon: Settings },
  ],
  campus: [
    { label: "Campus Hub", href: "/campus/dashboard", icon: LayoutDashboard },
    { label: "Students", href: "/campus/students", icon: Users },
    { label: "Opportunities", href: "/campus/opportunities", icon: BriefcaseBusiness },
    { label: "Placements", href: "/campus/placements", icon: GraduationCap },
    { label: "Reports", href: "/campus/reports", icon: FileText },
    { label: "Community", href: "/campus/community", icon: MessageSquare },
    { label: "Settings", href: "/campus/settings", icon: Settings },
  ],
  admin: [
    { label: "Admin Home", href: "/admin", icon: LayoutDashboard },
    { label: "Verifications", href: "/admin/verification", icon: ShieldCheck },
    { label: "Organizations", href: "/admin/organizations", icon: Building2 },
    { label: "Job Moderation", href: "/admin/jobs", icon: BriefcaseBusiness },
    { label: "Users", href: "/admin/users", icon: Users },
    { label: "Communities", href: "/admin/communities", icon: MessageSquare },
    { label: "Reports", href: "/admin/reports", icon: ClipboardList },
    { label: "Subscriptions", href: "/admin/subscriptions", icon: Sparkles },
    { label: "Audit Logs", href: "/admin/audit-logs", icon: FileText },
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
  const [user, setUser] = useState<{ full_name: string; email: string; account_type?: string } | null>(null);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(true);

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

  async function signOut() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    clearSessionToken();
    router.replace("/login");
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[var(--mastry-muted)]">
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

  return (
    <div className="flex min-h-screen bg-[var(--mastry-bg)]">
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-[var(--mastry-border)] bg-[var(--mastry-card)] transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-[var(--mastry-border)] px-4 py-4">
          <Link href="/"><BrandLogo /></Link>
          <button type="button" onClick={() => setOpen(false)} className="lg:hidden"><X size={18} /></button>
        </div>
        <div className="mx-3 mt-3 rounded-xl bg-[var(--mastry-light-blue)] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#075BCC] dark:text-[#7CC4FF]">
          {effectiveArea} Workspace
        </div>
        <nav className="max-h-[calc(100vh-195px)] space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== "/dashboard" && item.href !== "/admin" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-[#075BCC] text-white"
                    : "text-[var(--mastry-muted)] hover:bg-[var(--mastry-light-blue)] hover:text-[#075BCC]"
                }`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-[var(--mastry-border)] p-3">
          <div className="mb-2 px-2">
            <div className="truncate text-xs font-bold">{user.full_name}</div>
            <div className="truncate text-[11px] text-[var(--mastry-muted)]">{user.email}</div>
          </div>
          <div className="flex gap-2">
            <Link
              href="/"
              className="flex-1 rounded-xl border border-[var(--mastry-border)] px-2.5 py-2 text-center text-xs font-semibold text-[var(--mastry-muted)] hover:border-[#075BCC] hover:text-[#075BCC]"
            >
              Website
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#D34E5B] hover:bg-[#D34E5B]/10"
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[var(--mastry-border)] bg-[var(--mastry-card)]/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setOpen(true)} className="rounded-xl border border-[var(--mastry-border)] p-2 lg:hidden">
              <Menu size={18} />
            </button>
            <div>
              <h1 className="text-lg font-bold tracking-tight">{title}</h1>
              {subtitle && <p className="text-xs text-[var(--mastry-muted)]">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {area === "student" && (
              <Link
                href="/dashboard/ai-agent"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#075BCC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
              >
                <Bot size={14} /> AI Career Agent
              </Link>
            )}
            <Link
              href="/dashboard/notifications"
              className="relative rounded-xl border border-[var(--mastry-border)] p-2 text-[var(--mastry-muted)] hover:bg-[var(--mastry-light-blue)]"
              aria-label="Notifications"
            >
              <Bell size={16} />
              {unread > 0 && (
                <span className="tabular-nums absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#D34E5B] text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={toggle}
              aria-label="Toggle theme"
              className="rounded-xl border border-[var(--mastry-border)] p-2 text-[var(--mastry-muted)] hover:bg-[var(--mastry-light-blue)]"
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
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
                className="mt-4 inline-flex rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white hover:bg-[#071B4B]"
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
