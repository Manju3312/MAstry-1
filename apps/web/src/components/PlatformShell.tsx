"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { BrandLogo } from "@/components/BrandLogo";
import { isAdminAccount, isRecruiterAccount } from "@/lib/api";

interface NavDropdownItem {
  label: string;
  desc?: string;
  href: string;
}

interface NavGroup {
  label: string;
  href: string;
  highlight?: boolean;
  items?: NavDropdownItem[];
}

export function PlatformShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const isRecruiter = isRecruiterAccount(user);
  const isAdmin = isAdminAccount(user);
  const onRecruiterRoute = pathname === "/recruiter" || pathname.startsWith("/recruiter/");
  // Show the distinct Employer Zone navbar whenever signed in as a recruiter
  // OR while visiting any /recruiter/* page (including /recruiter/login and /recruiter/signup).
  const useRecruiterShell = isRecruiter || (onRecruiterRoute && !isAdmin);

  const showFooter = pathname === "/";
  const showMiniSearch = !useRecruiterShell && pathname !== "/" && pathname !== "/jobs";

  const workspaceHref = isAdmin
    ? "/admin"
    : useRecruiterShell
      ? "/recruiter"
      : "/dashboard";
  const workspaceLabel = isAdmin
    ? "Admin Console"
    : useRecruiterShell
      ? "Recruiter Hub"
      : "Candidate Hub";

  const studentNavGroups: NavGroup[] = [
    {
      label: "Jobs",
      href: "/jobs",
      items: [
        { label: "All Verified Jobs", desc: "Browse admin-verified openings", href: "/jobs" },
        { label: "Remote Roles", desc: "Work-from-anywhere opportunities", href: "/jobs/remote" },
        { label: "Hybrid Roles", desc: "Flexible office and remote positions", href: "/jobs/hybrid" },
        { label: "Onsite Roles", desc: "In-office corporate positions", href: "/jobs/onsite" },
      ],
    },
    {
      label: "Opportunities",
      href: "/opportunities",
      items: [
        { label: "All Programs", desc: "Curated career programs", href: "/opportunities" },
        { label: "Internships", desc: "Early-career experience roles", href: "/opportunities/internships" },
        { label: "Fellowships", desc: "Structured research & leadership", href: "/opportunities/fellowships" },
        { label: "Hackathons", desc: "Competitive innovation challenges", href: "/opportunities/hackathons" },
        { label: "Scholarships", desc: "Merit and academic grants", href: "/opportunities/scholarships" },
      ],
    },
    {
      label: "Community",
      href: "/community",
    },
    {
      label: "MHAstry AI",
      href: "/ai",
      highlight: true,
      items: [
        { label: "AI Workspace", desc: "Unified career & technical guidance", href: "/ai" },
        { label: "Resume Studio", desc: "ATS-optimized PDF & Word resumes", href: "/ai/resumes" },
        { label: "Cover Letters", desc: "Role-specific cover letters", href: "/ai/cover-letters" },
        { label: "Assessments", desc: "Structured practice evaluations", href: "/ai/exams" },
        { label: "Study Plans", desc: "Guided preparation roadmaps", href: "/ai/learning" },
        { label: "Memory", desc: "Saved career preferences", href: "/ai/memory" },
      ],
    },
    ...(user && !isAdmin
      ? [
          {
            label: "My Hub",
            href: "/dashboard",
            items: [
              { label: "Profile & Skills", desc: "Manage your candidate profile", href: "/dashboard" },
              { label: "My Resumes", desc: "Uploaded & tailored resumes", href: "/dashboard/resumes" },
              { label: "Applications", desc: "Track live status & updates", href: "/dashboard/applications" },
              { label: "Saved Jobs", desc: "Bookmarked verified positions", href: "/dashboard/saved" },
            ],
          },
        ]
      : []),
  ];

  const recruiterNavGroups: NavGroup[] = [
    {
      label: "Dashboard",
      href: "/recruiter",
    },
    {
      label: "Opportunities",
      href: "/recruiter/opportunities",
      items: [
        { label: "Manage Programs", desc: "All hackathons, scholarships & events", href: "/recruiter/opportunities" },
        { label: "Post Hackathon", desc: "Publish coding & innovation events", href: "/recruiter/opportunities?category=hackathon" },
        { label: "Post Scholarship", desc: "Publish merit & academic grants", href: "/recruiter/opportunities?category=scholarship" },
        { label: "Post Fellowship", desc: "Publish leadership & research programs", href: "/recruiter/opportunities?category=fellowship" },
        { label: "Post Internship", desc: "Publish early-career internship tracks", href: "/recruiter/opportunities?category=internship" },
      ],
    },
    {
      label: "Applicants",
      href: "/recruiter/applicants",
      items: [
        { label: "Manage Applicants", desc: "Review submissions & replies", href: "/recruiter/applicants" },
        { label: "AI Talent Screening", desc: "Rank by ATS score & criteria", href: "/recruiter/screening" },
      ],
    },
    {
      label: "Verification",
      href: "/recruiter/verification",
    },
    {
      label: "AI Assistant",
      href: "/ai",
      highlight: true,
      items: [
        { label: "AI Workspace", desc: "Hiring insights & JD drafting", href: "/ai" },
        { label: "Study & Playbooks", desc: "Structured role templates", href: "/ai/learning" },
        { label: "Memory", desc: "Organization preferences", href: "/ai/memory" },
      ],
    },
    {
      label: "Community",
      href: "/community",
    },
  ];

  const activeNavGroups = useRecruiterShell ? recruiterNavGroups : studentNavGroups;

  const workspaceMenuItems: NavDropdownItem[] = isAdmin
    ? [{ label: "Admin Console", href: "/admin" }]
    : useRecruiterShell
      ? [
          { label: "Employer Dashboard", href: "/recruiter" },
          { label: "Post a Job", href: "/recruiter/post-job" },
          { label: "Programs & Events", href: "/recruiter/opportunities" },
          { label: "Manage Applicants", href: "/recruiter/applicants" },
          { label: "AI Talent Screening", href: "/recruiter/screening" },
          { label: "Company Verification", href: "/recruiter/verification" },
        ]
      : [
          { label: "Profile & Skills", href: "/dashboard" },
          { label: "My Resumes", href: "/dashboard/resumes" },
          { label: "Applications", href: "/dashboard/applications" },
          { label: "Saved Jobs", href: "/dashboard/saved" },
        ];

  async function handleLogout() {
    setProfileMenuOpen(false);
    setMobileOpen(false);
    await logout();
    router.push(useRecruiterShell ? "/recruiter/login" : "/");
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#121224]">
      <header
        className={`sticky top-0 z-40 transition-colors ${
          useRecruiterShell
            ? "border-b border-[#E0B03C]/30 bg-[#0B1C48] text-white shadow-[0_4px_20px_rgba(6,26,72,0.25)]"
            : "border-b border-[#E7E7F1] bg-white text-[#121224] shadow-[0_2px_14px_rgba(18,18,36,0.05)]"
        }`}
        onMouseLeave={() => {
          setOpenMenu(null);
          setProfileMenuOpen(false);
        }}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
          {/* Left: Role-Specific Brand + Navigation */}
          <div className="flex items-center gap-5 lg:gap-7">
            <BrandLogo href={useRecruiterShell ? "/recruiter" : "/"} onDark={useRecruiterShell} compact={useRecruiterShell} />

            <nav
              className="hidden md:flex items-center gap-0.5 lg:gap-1"
              aria-label={useRecruiterShell ? "Recruiter navigation" : "Candidate navigation"}
            >
              {activeNavGroups.map((group) => {
                const active =
                  group.href === "/recruiter" || group.href === "/dashboard"
                    ? pathname === group.href
                    : pathname === group.href ||
                      (group.href !== "/" && pathname.startsWith(`${group.href}/`));
                const isOpen = openMenu === group.label;

                return (
                  <div
                    key={group.label}
                    className="relative"
                    onMouseEnter={() => group.items && setOpenMenu(group.label)}
                    onMouseLeave={() => setOpenMenu(null)}
                  >
                    <Link
                      href={group.href}
                      onClick={() => setOpenMenu(null)}
                      className={`relative inline-flex items-center gap-1 whitespace-nowrap px-3 py-5 text-[13.5px] font-semibold transition-colors ${
                        useRecruiterShell
                          ? active
                            ? "text-white after:absolute after:bottom-0 after:left-3 after:right-3 after:h-[3px] after:rounded-t-full after:bg-[#E0B03C]"
                            : "text-blue-100/85 hover:text-white"
                          : active
                            ? "text-[#121224] after:absolute after:bottom-0 after:left-3 after:right-3 after:h-[3px] after:rounded-t-full after:bg-[#275DF5]"
                            : "text-[#474D6A] hover:text-[#121224]"
                      }`}
                    >
                      {group.highlight && <Sparkles className={`h-3.5 w-3.5 ${useRecruiterShell ? "text-[#F6D67B]" : "text-[#E0B03C]"}`} />}
                      <span>{group.label}</span>
                      {group.items && (
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            useRecruiterShell
                              ? isOpen ? "rotate-180 text-[#F6D67B]" : "text-blue-200/70"
                              : isOpen ? "rotate-180 text-[#275DF5]" : "text-[#717B9E]"
                          }`}
                        />
                      )}
                    </Link>

                    {/* Role-Specific Hover Dropdown Panel */}
                    {group.items && isOpen && (
                      <div className="absolute left-0 top-full w-64 rounded-2xl border border-[#E7E7F1] bg-white p-2 text-[#121224] shadow-[0_14px_36px_rgba(18,18,36,0.14)]">
                        {group.items.map((sub) => (
                          <Link
                            key={`${sub.label}-${sub.href}`}
                            href={sub.href}
                            onClick={() => setOpenMenu(null)}
                            className="block rounded-xl px-3.5 py-2.5 transition hover:bg-[#F1F5FF]"
                          >
                            <p className="text-xs font-bold text-[#121224]">{sub.label}</p>
                            {sub.desc && (
                              <p className="mt-0.5 text-[11px] text-[#717B9E]">{sub.desc}</p>
                            )}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Right: Role-Specific Action Cluster */}
          <div className="hidden md:flex items-center gap-2.5">
            {showMiniSearch && (
              <Link
                href="/jobs"
                className="hidden lg:inline-flex items-center gap-2 rounded-full border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2 text-xs font-medium text-[#717B9E] transition hover:border-[#275DF5] hover:bg-white hover:text-[#121224]"
              >
                <Search className="h-3.5 w-3.5 text-[#275DF5]" />
                Search jobs here…
              </Link>
            )}

            {loading ? (
              <div className={`h-9 w-36 animate-pulse rounded-full ${useRecruiterShell ? "bg-white/15" : "bg-slate-100"}`} />
            ) : user ? (
              <div className="flex items-center gap-2.5">
                {useRecruiterShell && pathname !== "/recruiter/post-job" && (
                  <Link
                    href="/recruiter/post-job"
                    className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#E0B03C] px-4 py-2 text-xs font-extrabold text-[#0B1C48] transition hover:bg-[#F0C954]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    Post Job
                  </Link>
                )}

                {!user.email_verified && (
                  <Link
                    href="/verify-email"
                    className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    Verify Email
                  </Link>
                )}

                <Link
                  href={isAdmin ? "/admin" : useRecruiterShell ? "/recruiter/applicants" : "/dashboard/applications"}
                  aria-label="Updates"
                  title={useRecruiterShell ? "Applicants" : "Applications"}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                    useRecruiterShell
                      ? "border-white/20 text-blue-100 hover:border-[#E0B03C] hover:bg-white/10 hover:text-white"
                      : "border-[#E7E7F1] text-[#474D6A] hover:border-[#275DF5] hover:bg-[#F1F5FF] hover:text-[#275DF5]"
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </Link>

                {/* Role-Specific Profile Dropdown */}
                <div
                  className="relative"
                  onMouseEnter={() => setProfileMenuOpen(true)}
                  onMouseLeave={() => setProfileMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    className={`inline-flex items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-xs font-bold transition ${
                      useRecruiterShell
                        ? "border-white/25 bg-white/10 text-white hover:border-[#E0B03C]"
                        : "border-[#E7E7F1] bg-white text-[#121224] hover:border-[#275DF5]"
                    }`}
                  >
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                        useRecruiterShell ? "bg-[#E0B03C] text-[#0B1C48]" : "bg-[#275DF5] text-white"
                      }`}
                    >
                      {(user.full_name || "U")[0]?.toUpperCase()}
                    </span>
                    <span className="max-w-[110px] truncate">{user.full_name}</span>
                    <ChevronDown className={`h-3.5 w-3.5 ${useRecruiterShell ? "text-blue-200" : "text-[#717B9E]"}`} />
                  </button>

                  {profileMenuOpen && (
                    <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-[#E7E7F1] bg-white p-2 text-[#121224] shadow-[0_14px_36px_rgba(18,18,36,0.14)]">
                      <div className="border-b border-[#F0F1F6] px-3 py-2.5">
                        <p className="truncate text-xs font-extrabold text-[#121224]">{user.full_name}</p>
                        <p className="truncate text-[11px] text-[#717B9E]">{user.email}</p>
                        <span
                          className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            useRecruiterShell
                              ? "bg-[#FDF6E3] text-[#8A6400]"
                              : "bg-[#EEF4FF] text-[#275DF5]"
                          }`}
                        >
                          {isAdmin ? <ShieldCheck className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                          {isAdmin ? "Administrator" : useRecruiterShell ? "Recruiter / Employer" : "Candidate"}
                        </span>
                      </div>
                      <div className="py-1">
                        {workspaceMenuItems.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setProfileMenuOpen(false)}
                            className="block rounded-xl px-3 py-2 text-xs font-semibold text-[#474D6A] hover:bg-[#F1F5FF] hover:text-[#121224]"
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                      <div className="border-t border-[#F0F1F6] pt-1">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : useRecruiterShell ? (
              <div className="flex items-center gap-2.5">
                <Link
                  href="/recruiter/login"
                  className="rounded-full border border-white/40 px-4 py-2 text-xs font-bold text-white transition hover:border-white hover:bg-white/10"
                >
                  Employer Login
                </Link>
                <Link
                  href="/recruiter/signup"
                  className="rounded-full bg-[#E0B03C] px-4 py-2 text-xs font-extrabold text-[#0B1C48] transition hover:bg-[#F0C954]"
                >
                  Register Company
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  href="/login"
                  className="rounded-full border border-[#275DF5] px-5 py-2 text-sm font-bold text-[#275DF5] transition hover:bg-[#F1F5FF]"
                >
                  Login
                </Link>
                <Link
                  href="/signup"
                  className="rounded-full bg-[#275DF5] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E4AD4]"
                >
                  Register
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center rounded-full border p-2 md:hidden ${
              useRecruiterShell
                ? "border-white/30 text-white"
                : "border-[#E7E7F1] text-[#121224]"
            }`}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer (matches active Student or Recruiter navbar!) */}
        {mobileOpen && (
          <div
            className={`max-h-[calc(100vh-64px)] overflow-y-auto border-t px-4 py-4 md:hidden ${
              useRecruiterShell
                ? "border-white/10 bg-[#0B1C48] text-white"
                : "border-[#E7E7F1] bg-white text-[#121224]"
            }`}
          >
            <div className="flex flex-col gap-3">
              {activeNavGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                  <Link
                    href={group.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-extrabold ${
                      useRecruiterShell ? "hover:bg-white/10" : "hover:bg-[#F1F5FF]"
                    }`}
                  >
                    {group.highlight && <Sparkles className="h-4 w-4 text-[#E0B03C]" />}
                    {group.label}
                  </Link>
                  {group.items && (
                    <div
                      className={`ml-4 flex flex-col gap-0.5 border-l pl-3 ${
                        useRecruiterShell ? "border-white/15" : "border-[#E7E7F1]"
                      }`}
                    >
                      {group.items.slice(0, 4).map((sub) => (
                        <Link
                          key={`${sub.label}-${sub.href}`}
                          href={sub.href}
                          onClick={() => setMobileOpen(false)}
                          className={`rounded-lg px-2 py-1.5 text-xs font-medium ${
                            useRecruiterShell
                              ? "text-blue-100 hover:bg-white/10"
                              : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#275DF5]"
                          }`}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              <div className={`mt-2 border-t pt-3 flex flex-col gap-2 ${useRecruiterShell ? "border-white/15" : "border-[#F0F1F6]"}`}>
                {user ? (
                  <>
                    <Link
                      href={workspaceHref}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold ${
                        useRecruiterShell ? "bg-[#E0B03C] text-[#0B1C48]" : "bg-[#275DF5] text-white"
                      }`}
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Open {workspaceLabel}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={`flex items-center justify-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold ${
                        useRecruiterShell ? "border-white/25 text-red-200" : "border-[#E7E7F1] text-red-600"
                      }`}
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </>
                ) : useRecruiterShell ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/recruiter/login"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-full border border-white/40 py-2.5 text-center text-sm font-bold text-white"
                    >
                      Employer Login
                    </Link>
                    <Link
                      href="/recruiter/signup"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-full bg-[#E0B03C] py-2.5 text-center text-sm font-extrabold text-[#0B1C48]"
                    >
                      Register
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-full border border-[#275DF5] py-2.5 text-center text-sm font-bold text-[#275DF5]"
                    >
                      Login
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-full bg-[#275DF5] py-2.5 text-center text-sm font-bold text-white"
                    >
                      Register
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {showFooter && (
        <footer className="border-t border-[#E7E7F1] bg-white">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
              <div className="flex flex-col gap-2.5 lg:col-span-5">
                <BrandLogo href="/" compact />
                <p className="max-w-sm text-xs leading-relaxed text-[#474D6A]">
                  Bridging talent and opportunities — an enterprise career, community, and AI-enabled recruitment platform.
                </p>
              </div>
              <div className="lg:col-span-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#121224]">Platform</p>
                <div className="mt-3 flex flex-col gap-2 text-xs font-semibold text-[#474D6A]">
                  <Link href="/jobs" className="hover:text-[#275DF5]">Verified Jobs</Link>
                  <Link href="/opportunities" className="hover:text-[#275DF5]">Opportunities</Link>
                  <Link href="/community" className="hover:text-[#275DF5]">Community</Link>
                  <Link href="/ai" className="hover:text-[#275DF5]">MHAstry AI</Link>
                  <Link href="/login" className="hover:text-[#275DF5]">Candidate Login</Link>
                </div>
              </div>
              <div className="lg:col-span-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#121224]">Legal &amp; Trust</p>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-semibold text-[#474D6A]">
                  <Link href="/policies" className="hover:text-[#275DF5]">Legal Center</Link>
                  <Link href="/privacy" className="hover:text-[#275DF5]">Privacy Policy</Link>
                  <Link href="/terms" className="hover:text-[#275DF5]">Terms of Service</Link>
                  <Link href="/ai-policy" className="hover:text-[#275DF5]">AI Policy</Link>
                  <Link href="/cookies" className="hover:text-[#275DF5]">Cookies</Link>
                  <Link href="/community-guidelines" className="hover:text-[#275DF5]">Guidelines</Link>
                  <Link href="/grievance" className="hover:text-[#275DF5]">Grievance</Link>
                </div>
              </div>
            </div>
            <div className="mt-8 border-t border-[#F0F1F6] pt-5 text-center text-[11px] text-[#717B9E] sm:text-left">
              © {new Date().getFullYear()} MHAstry™. All rights reserved.
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
