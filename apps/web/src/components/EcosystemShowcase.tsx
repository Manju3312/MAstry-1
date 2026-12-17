"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bell,
  Bookmark,
  Bot,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Hash,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Search,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { CircularProgress, MastryBotMascot } from "@/components/ui/Primitives";

interface PublicStats {
  verified_jobs?: number;
  verified_employers?: number;
  opportunities?: number;
  students?: number;
}

interface PublicJob {
  id: string;
  slug: string;
  title: string;
  company_name: string;
  city?: string | null;
  work_mode?: string | null;
  employment_type?: string | null;
  required_skills?: string[];
}

type PreviewTab = "dashboard" | "agent" | "jobs" | "resume" | "community" | "recruiter";

export function EcosystemShowcase({
  stats,
  jobs,
}: {
  stats: PublicStats | null;
  jobs: PublicJob[];
}) {
  const [tab, setTab] = useState<PreviewTab>("dashboard");

  const tabs: Array<{ id: PreviewTab; label: string }> = [
    { id: "dashboard", label: "Student Dashboard" },
    { id: "agent", label: "AI Career Agent" },
    { id: "jobs", label: "Find Jobs" },
    { id: "resume", label: "Resume Center" },
    { id: "community", label: "Community" },
    { id: "recruiter", label: "MAstry Recruit" },
  ];

  const verifiedJobsCount = stats?.verified_jobs ?? jobs.length;
  const opportunitiesCount = stats?.opportunities ?? 0;
  const employersCount = stats?.verified_employers ?? 0;
  const studentsCount = stats?.students ?? 0;

  return (
    <div className="space-y-4">
      {/* Switcher Pills matching showcase bottom screens */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                tab === t.id
                  ? "bg-[#0056C8] text-white shadow-sm"
                  : "border border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)] hover:border-[#0056C8] hover:text-[#0056C8]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Link href="/signup" className="text-xs font-extrabold text-[#0056C8] hover:underline">
          Open Live Workspace →
        </Link>
      </div>

      {/* Main Interactive Frame mimicking the exact Center Showcase from uploaded image */}
      <div className="overflow-hidden rounded-3xl border border-[var(--mastry-border)] bg-[#F5F8FF] shadow-[var(--mastry-shadow-md)] dark:bg-[#0B1730]">
        {tab === "dashboard" && (
          <div className="grid lg:grid-cols-12">
            {/* Mini Sidebar mirroring WorkspaceShell */}
            <div className="hidden border-r border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 lg:col-span-3 lg:flex lg:flex-col lg:justify-between">
              <div>
                <div className="mb-4">
                  <BrandLogo compact={false} />
                </div>
                <div className="space-y-1 text-xs font-semibold">
                  <div className="flex items-center gap-2 rounded-xl bg-[#0056C8] px-3 py-2 text-white">
                    <LayoutDashboard size={14} /> Dashboard
                  </div>
                  <Link href="/jobs" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <Search size={14} /> Find Jobs
                  </Link>
                  <Link href="/opportunities" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <Sparkles size={14} /> Opportunities
                  </Link>
                  <Link href="/dashboard/ai-agent" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <Bot size={14} /> AI Career Agent
                  </Link>
                  <Link href="/dashboard/resume" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <FileText size={14} /> Resume Center
                  </Link>
                  <Link href="/dashboard/applications" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <ClipboardList size={14} /> Applications
                  </Link>
                  <Link href="/communities" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <Users size={14} /> Community
                  </Link>
                  <Link href="/messages" className="flex items-center justify-between rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <span className="flex items-center gap-2"><MessageSquare size={14} /> Messages</span>
                  </Link>
                  <Link href="/dashboard/growth" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--mastry-muted)] hover:bg-[#EBF2FF] hover:text-[#0056C8]">
                    <TrendingUp size={14} /> Career Growth
                  </Link>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-[var(--mastry-border)] pt-3">
                <div className="flex items-center gap-2 px-2 text-xs font-semibold text-[var(--mastry-muted)]">
                  <Settings size={14} /> Settings
                </div>
                <Link href="/login" className="flex items-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-2 dark:bg-[#0B1730]">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0056C8] text-[10px] font-extrabold text-white">
                    M
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-extrabold">Student Workspace</div>
                    <div className="truncate text-[10px] text-[var(--mastry-muted)]">Sign in to personalize</div>
                  </div>
                </Link>
              </div>
            </div>

            {/* Right Main Panel */}
            <div className="space-y-4 p-4 sm:p-5 lg:col-span-9">
              {/* Top Search & Notification Bar */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-lg font-extrabold tracking-tight">👋 Welcome to MAstry,</div>
                  <p className="text-xs text-[var(--mastry-muted)]">Let&apos;s take the next step in your career journey.</p>
                </div>
                <div className="hidden items-center gap-2 sm:flex">
                  <Link
                    href="/jobs"
                    className="flex items-center gap-2 rounded-full border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-1.5 text-[11px] text-[var(--mastry-muted)]"
                  >
                    <Search size={12} /> Search jobs, internships...
                    <kbd className="rounded border border-[var(--mastry-border)] px-1 text-[9px]">⌘K</kbd>
                  </Link>
                  <span className="rounded-full border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-1.5 text-[var(--mastry-muted)]">
                    <Bell size={14} />
                  </span>
                  <Link href="/login" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#031B4E] text-[10px] font-extrabold text-white">
                    Go
                  </Link>
                </div>
              </div>

              {/* Hero Card matching uploaded visual */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#031B4E] via-[#0056C8] to-[#0297ED] p-5 text-white shadow-sm">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="max-w-sm">
                    <h3 className="text-lg font-extrabold">Your AI Career Agent is Ready</h3>
                    <p className="mt-1 text-xs text-[#EBF2FF]">
                      Find the best opportunities, tailor your resume and apply — all in one place.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link
                        href="/dashboard/ai-agent"
                        className="rounded-xl bg-[#031B4E] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#021236]"
                      >
                        Try AI Agent →
                      </Link>
                      <Link
                        href="/how-it-works"
                        className="rounded-xl border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        + How it works
                      </Link>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="hidden sm:block">
                      <MastryBotMascot size={86} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
                      {[
                        { label: "Find Jobs", href: "/jobs", icon: Search },
                        { label: "Tailor Resume", href: "/dashboard/resume/builder", icon: FileText },
                        { label: "Auto Apply", href: "/dashboard/ai-agent", icon: Sparkles },
                        { label: "Track Status", href: "/dashboard/applications", icon: ClipboardCheck },
                      ].map((q) => {
                        const Icon = q.icon;
                        return (
                          <Link
                            key={q.label}
                            href={q.href}
                            className="flex items-center gap-2 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#0F172A] shadow-xs hover:bg-white"
                          >
                            <Icon size={12} className="text-[#0056C8]" />
                            <span>{q.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Live Platform Metric Cards with Circular Progress Ring */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] text-[#0056C8]">
                    <Send size={16} />
                  </span>
                  <div>
                    <div className="tabular-nums text-lg font-extrabold">{verifiedJobsCount}</div>
                    <div className="text-[10px] font-semibold text-[var(--mastry-muted)]">Verified Jobs</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF6E5] text-[#D97706]">
                    <Trophy size={16} />
                  </span>
                  <div>
                    <div className="tabular-nums text-lg font-extrabold">{opportunitiesCount}</div>
                    <div className="text-[10px] font-semibold text-[var(--mastry-muted)]">Opportunities</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
                    <BriefcaseBusiness size={16} />
                  </span>
                  <div>
                    <div className="tabular-nums text-lg font-extrabold">{employersCount}</div>
                    <div className="text-[10px] font-semibold text-[var(--mastry-muted)]">Verified Orgs</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3">
                  <CircularProgress percent={100} size={38} strokeWidth={4.5} />
                  <div>
                    <div className="tabular-nums text-lg font-extrabold">{studentsCount}</div>
                    <div className="text-[10px] font-semibold text-[var(--mastry-muted)]">Students</div>
                  </div>
                </div>
              </div>

              {/* Lower Preview: Live Verified Jobs + Career Progress Checklist */}
              <div className="grid gap-3 md:grid-cols-12">
                <div className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3.5 md:col-span-8">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold">Recommended Verified Jobs</span>
                    <Link href="/jobs" className="text-[11px] font-bold text-[#0056C8] hover:underline">
                      View All →
                    </Link>
                  </div>
                  {jobs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--mastry-border)] p-4 text-center text-xs text-[var(--mastry-muted)]">
                      No verified company openings published yet — employers can post from{" "}
                      <Link href="/for-employers" className="font-bold text-[#0056C8] underline">
                        MAstry Recruit
                      </Link>
                      .
                    </div>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      {jobs.slice(0, 3).map((j) => (
                        <Link
                          key={j.id}
                          href={`/jobs/${j.slug}`}
                          className="flex flex-col justify-between rounded-xl border border-[var(--mastry-border)] p-2.5 transition hover:border-[#0056C8]"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EBF2FF] text-xs font-extrabold text-[#0056C8]">
                                {(j.company_name || "M")[0]}
                              </span>
                              <Bookmark size={12} className="text-[var(--mastry-muted)]" />
                            </div>
                            <div className="mt-2 truncate text-xs font-extrabold">{j.title}</div>
                            <div className="truncate text-[10px] text-[var(--mastry-muted)]">
                              {j.company_name} · {j.city || j.work_mode || "India"}
                            </div>
                          </div>
                          <span className="mt-2 inline-block w-fit rounded-full bg-[#138A62]/12 px-2 py-0.5 text-[10px] font-bold text-[#138A62]">
                            Verified
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-3.5 md:col-span-4">
                  <div className="text-xs font-extrabold">Your Career Progress</div>
                  {[
                    { label: "Complete Profile", pct: 100 },
                    { label: "Upload Resume", pct: 100 },
                    { label: "Add Projects", pct: 80 },
                    { label: "Verify College", pct: 100 },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="flex items-center gap-1 font-semibold">
                        <CheckCircle2 size={11} className="text-[#138A62]" /> {row.label}
                      </span>
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div className="h-full rounded-full bg-[#0056C8]" style={{ width: `${row.pct}%` }} />
                      </div>
                    </div>
                  ))}
                  <Link
                    href="/signup"
                    className="mt-1 block rounded-xl bg-[#0056C8] py-1.5 text-center text-[11px] font-bold text-white"
                  >
                    Start Free Profile →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "agent" && (
          <div className="p-5 sm:p-6">
            <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5">
              <div className="flex items-center justify-between border-b border-[var(--mastry-border)] pb-3">
                <span className="text-sm font-extrabold">AI Career Agent (Approval-Gated)</span>
                <div className="flex gap-2 text-xs font-bold">
                  <span className="rounded-lg bg-[#EBF2FF] px-2.5 py-1 text-[#0056C8]">Chat</span>
                  <span className="px-2.5 py-1 text-[var(--mastry-muted)]">Activity</span>
                </div>
              </div>
              <div className="flex justify-end">
                <div className="rounded-2xl rounded-tr-sm bg-[#0056C8] px-4 py-2.5 text-xs font-medium text-white">
                  Find verified internships, check my eligibility, tailor my default resume and prepare applications.
                </div>
              </div>
              <div className="space-y-2 rounded-2xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-4 dark:bg-[#132852]">
                {[
                  "Analyzing your profile & default resume",
                  "Finding verified matching opportunities",
                  "Tailoring your resume per job description",
                  "Preparing applications for explicit approval",
                ].map((step) => (
                  <div key={step} className="flex items-center justify-between text-xs font-semibold">
                    <span>✓ {step}</span>
                    <CheckCircle2 size={14} className="text-[#138A62]" />
                  </div>
                ))}
              </div>
              <div className="flex gap-2.5">
                <Link href="/dashboard/ai-agent" className="flex-1 rounded-xl bg-[#0056C8] py-2.5 text-center text-xs font-extrabold text-white">
                  Open Live AI Career Agent →
                </Link>
                <Link href="/jobs" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2.5 text-xs font-bold">
                  View All Jobs
                </Link>
              </div>
            </div>
          </div>
        )}

        {tab === "jobs" && (
          <div className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap gap-2">
              {["All Jobs", "Internships", "Full-time", "Remote", "Hackathons"].map((chip, idx) => (
                <Link
                  key={chip}
                  href="/jobs"
                  className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                    idx === 0 ? "bg-[#0056C8] text-white" : "border border-[var(--mastry-border)] bg-[var(--mastry-card)]"
                  }`}
                >
                  {chip}
                </Link>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {(jobs.length > 0 ? jobs : []).map((j) => (
                <Link key={j.id} href={`/jobs/${j.slug}`} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4">
                  <div className="flex justify-between">
                    <span className="text-sm font-extrabold">{j.title}</span>
                    <span className="rounded-full bg-[#138A62]/12 px-2 py-0.5 text-[11px] font-bold text-[#138A62]">Verified</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">{j.company_name} · {j.city || j.work_mode}</p>
                </Link>
              ))}
              {jobs.length === 0 && (
                <div className="col-span-2 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 text-center text-xs text-[var(--mastry-muted)]">
                  No verified openings live right now. <Link href="/jobs" className="font-bold text-[#0056C8] underline">Browse Jobs Catalog →</Link>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "resume" && (
          <div className="p-5 sm:p-6">
            <div className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5">
              <div className="grid grid-cols-3 border-b border-[var(--mastry-border)] pb-2 text-center text-xs font-extrabold">
                <span className="text-[#0056C8]">My Resumes</span>
                <span className="text-[var(--mastry-muted)]">Builder</span>
                <span className="text-[var(--mastry-muted)]">Analyzer (ATS)</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#0056C8]/20 bg-[#F5F8FF] p-3 dark:bg-[#132852]">
                <div>
                  <div className="text-sm font-extrabold">Default Master Resume</div>
                  <div className="text-xs text-[var(--mastry-muted)]">Protected source of truth for all AI tailoring</div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62]">
                  <Lock size={10} /> Protected
                </span>
              </div>
              <Link href="/dashboard/resume" className="block rounded-xl bg-[#0056C8] py-2.5 text-center text-xs font-extrabold text-white">
                Open Resume Center →
              </Link>
            </div>
          </div>
        )}

        {tab === "community" && (
          <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
            <div className="space-y-1.5 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 text-xs font-bold">
              <div className="mb-2 text-[10px] uppercase text-[var(--mastry-muted)]">My Communities</div>
              <div className="rounded-lg bg-[#EBF2FF] px-3 py-2 text-[#0056C8]">MAstry Hub</div>
              <div className="px-3 py-1.5 text-[var(--mastry-muted)]">AI &amp; Machine Learning</div>
              <div className="px-3 py-1.5 text-[var(--mastry-muted)]">Placement Prep</div>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 sm:col-span-2">
              <div className="flex items-center gap-1.5 border-b border-[var(--mastry-border)] pb-2 text-sm font-extrabold">
                <Hash size={15} className="text-[#0056C8]" /> job-opportunities
              </div>
              <p className="my-4 text-xs text-[var(--mastry-muted)]">
                Real-time student channels backed by PostgreSQL &amp; Supabase Realtime. Share drives, interview experiences, and team invites safely.
              </p>
              <Link href="/communities" className="block rounded-xl bg-[#0056C8] py-2 text-center text-xs font-extrabold text-white">
                Explore Communities →
              </Link>
            </div>
          </div>
        )}

        {tab === "recruiter" && (
          <div className="space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <BrandLogo subBrand="Recruit" showTagline={false} />
              <Link href="/for-employers" className="rounded-xl bg-[#0056C8] px-4 py-1.5 text-xs font-bold text-white">
                Start Hiring →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 text-center sm:grid-cols-4">
              <div>
                <div className="tabular-nums text-2xl font-extrabold">{verifiedJobsCount}</div>
                <div className="text-xs text-[var(--mastry-muted)]">Active Jobs</div>
              </div>
              <div>
                <div className="tabular-nums text-2xl font-extrabold">{employersCount}</div>
                <div className="text-xs text-[var(--mastry-muted)]">Verified Companies</div>
              </div>
              <div>
                <div className="tabular-nums text-2xl font-extrabold text-[#0056C8]">Kanban</div>
                <div className="text-xs text-[var(--mastry-muted)]">Pipeline Stages</div>
              </div>
              <div>
                <div className="tabular-nums text-2xl font-extrabold text-[#138A62]">Verified</div>
                <div className="text-xs text-[var(--mastry-muted)]">Campus Talent</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
