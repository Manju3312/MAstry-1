"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bookmark,
  Bot,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Search,
  Send,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  Card,
  CircularProgress,
  EmptyState,
  LoadingBlock,
  RoleHeroBanner,
  StatusBadge,
  VerificationBadge,
} from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunityItem {
  id: string;
  name: string;
  category: string;
  members_count: number;
  is_member: boolean;
}

export default function StudentDashboardPage() {
  const [profile, setProfile] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  async function loadAll() {
    setLoading(true);
    try {
      const [p, j, a, c] = await Promise.all([
        apiFetch<any>("/api/v1/profiles/me").catch(() => null),
        apiFetch<{ items: any[] }>("/api/v1/jobs?limit=6").catch(() => ({ items: [] })),
        apiFetch<any[]>("/api/v1/applications").catch(() => []),
        apiFetch<CommunityItem[]>("/api/v1/communities").catch(() => []),
      ]);
      setProfile(p);
      setJobs(j.items || []);
      setApps(a || []);
      setCommunities(c || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function toggleSave(jobId: string) {
    try {
      const res = await apiFetch<{ saved: boolean }>(`/api/v1/saved-jobs/${jobId}`, { method: "POST" });
      setSavedIds((prev) => ({ ...prev, [jobId]: res.saved }));
      setNotice(res.saved ? "Saved to bookmarks." : "Removed from bookmarks.");
    } catch {
      setNotice("Unable to update bookmark right now.");
    }
  }

  async function joinCommunity(id: string) {
    try {
      await apiFetch(`/api/v1/communities/${id}/join`, { method: "POST" });
      setCommunities((prev) =>
        prev.map((c) => (c.id === id ? { ...c, is_member: true, members_count: c.members_count + 1 } : c))
      );
      setNotice("Joined community.");
    } catch {
      setNotice("Unable to join community right now.");
    }
  }

  const firstName = (profile?.full_name || "Student").trim().split(/\s+/)[0];
  const shortlistedCount = apps.filter((a) => a.status === "shortlisted").length;
  const interviewApps = apps.filter((a) => a.status === "interview");
  const completionPercent = profile?.completion_percent ?? 0;

  const projectCount = profile?.projects?.length || 0;
  const progressSteps = [
    {
      label: "Complete Profile",
      done: Boolean(profile?.degree && (profile?.skills?.length || 0) > 0),
      pct: profile?.degree && (profile?.skills?.length || 0) > 0 ? 100 : 45,
      href: "/dashboard/profile/edit",
    },
    {
      label: "Upload Resume",
      done: Boolean(profile?.default_resume),
      pct: profile?.default_resume ? 100 : 0,
      href: "/dashboard/resume/upload",
    },
    {
      label: "Add Projects",
      done: projectCount > 0,
      pct: projectCount > 1 ? 100 : projectCount === 1 ? 80 : 0,
      href: "/dashboard/profile/edit",
    },
    {
      label: "Verify Student Status",
      done: Boolean(profile?.profile_verification?.student_verified),
      pct: profile?.profile_verification?.student_verified
        ? 100
        : profile?.profile_verification?.status === "pending"
        ? 65
        : 20,
      href: "/dashboard/verification",
    },
  ];

  const featuredCommunity = communities.find((c) => !c.is_member) || communities[0];

  return (
    <WorkspaceShell
      area="student"
      title="Dashboard"
      subtitle="Verified opportunities, AI Career Agent, master resume, and community hubs."
    >
      {loading ? (
        <LoadingBlock label="Loading your MAstry workspace..." />
      ) : (
        <div className="space-y-6">
          {/* Greeting Row */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[var(--mastry-text)] sm:text-[28px]">
                👋 Hey {firstName},
              </h2>
              <p className="mt-1 text-sm text-[var(--mastry-muted)]">
                Let&apos;s take the next step in your career journey.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <VerificationBadge status={profile?.email_verified ? "email_verified" : "not_verified"} />
                <Link href="/dashboard/verification" className="inline-flex items-center gap-1.5">
                  <VerificationBadge
                    status={
                      profile?.profile_verification?.student_verified
                        ? "student_verified"
                        : profile?.profile_verification?.status &&
                          profile.profile_verification.status !== "unverified"
                        ? profile.profile_verification.status
                        : "not_verified"
                    }
                    label={
                      profile?.profile_verification?.student_verified
                        ? "Student Verified"
                        : profile?.profile_verification?.status === "pending"
                        ? "Student Verification Pending"
                        : profile?.profile_verification?.status === "needs_resubmission"
                        ? "Verification Resubmission Needed"
                        : profile?.profile_verification?.status === "rejected"
                        ? "Verification Rejected"
                        : "Student Verification Required"
                    }
                  />
                </Link>
              </div>
            </div>
            {notice && (
              <span className="rounded-full bg-[#138A62]/12 px-3 py-1 text-xs font-bold text-[#138A62]">
                {notice}
              </span>
            )}
          </div>

          {/* Signature Hero Banner with AI Bot Mascot + 4 Right Quick Pills */}
          <RoleHeroBanner
            title="Your AI Career Agent is Ready"
            description="Find the best opportunities, tailor your resume and apply — all in one place."
            primaryCta={{ label: "Try AI Agent", href: "/dashboard/ai-agent" }}
            secondaryCta={{ label: "+ How it works", href: "/how-it-works" }}
            showMascot
            quickActions={[
              { label: "Find Jobs", href: "/dashboard/jobs", icon: <Search size={14} /> },
              { label: "Tailor Resume", href: "/dashboard/resume/builder", icon: <FileText size={14} /> },
              { label: "Auto Apply", href: "/dashboard/ai-agent", icon: <Sparkles size={14} /> },
              { label: "Track Status", href: "/dashboard/applications", icon: <ClipboardCheck size={14} /> },
            ]}
          />

          {/* 4 Icon Metric Stat Cards matching showcase */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/dashboard/applications" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EBF2FF] text-[#0056C8]">
                  <Send size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold text-[var(--mastry-text)]">{apps.length}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Applications</div>
                </div>
              </Card>
            </Link>

            <Link href="/dashboard/applications" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6E5] text-[#C47A13]">
                  <Trophy size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold text-[var(--mastry-text)]">
                    {shortlistedCount}
                  </div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Shortlisted</div>
                </div>
              </Card>
            </Link>

            <Link href="/dashboard/interviews" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F3EFFE] text-[#6D28D9]">
                  <CalendarDays size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold text-[var(--mastry-text)]">
                    {interviewApps.length}
                  </div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Interviews</div>
                </div>
              </Card>
            </Link>

            <Link href="/dashboard/profile/edit" className="block">
              <Card className="flex items-center gap-3.5 transition hover:border-[#0056C8]">
                <CircularProgress percent={completionPercent} size={52} strokeWidth={5.5} />
                <div>
                  <div className="tabular-nums text-2xl font-extrabold text-[var(--mastry-text)]">
                    {completionPercent}%
                  </div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Profile Complete</div>
                </div>
              </Card>
            </Link>
          </div>

          {/* Lower Split Grid */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold tracking-tight">Recommended for You</h3>
                <Link href="/dashboard/jobs" className="text-xs font-bold text-[#0056C8] hover:underline">
                  View All →
                </Link>
              </div>

              {jobs.length === 0 ? (
                <EmptyState
                  title="No verified jobs published yet"
                  description="Upload your default resume so the AI Career Agent calculates match scores as soon as verified companies publish roles."
                  action={
                    <Link
                      href="/dashboard/resume/upload"
                      className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white"
                    >
                      Upload Default Resume
                    </Link>
                  }
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {jobs.slice(0, 6).map((job) => {
                    const score = job.match_preview?.score;
                    const companyInitial = (job.company_name || "M")[0].toUpperCase();
                    const isSaved = Boolean(savedIds[job.id]);
                    const tags = [
                      job.employment_type,
                      ...(job.required_skills || []).slice(0, 1),
                    ].filter(Boolean);

                    return (
                      <Card key={job.id} className="flex flex-col justify-between gap-4 transition hover:border-[#0056C8]">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] text-base font-extrabold text-[#0056C8]">
                              {companyInitial}
                            </div>
                            <button
                              type="button"
                              onClick={() => void toggleSave(job.id)}
                              aria-label="Bookmark job"
                              className={`rounded-lg p-1.5 transition ${
                                isSaved
                                  ? "bg-[#EBF2FF] text-[#0056C8]"
                                  : "text-[var(--mastry-muted)] hover:bg-[#F5F8FF]"
                              }`}
                            >
                              <Bookmark size={15} fill={isSaved ? "currentColor" : "none"} />
                            </button>
                          </div>

                          <Link
                            href={`/dashboard/jobs/${job.id}`}
                            className="mt-3 block truncate text-[15px] font-extrabold text-[var(--mastry-text)] hover:text-[#0056C8]"
                          >
                            {job.title}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-[var(--mastry-muted)]">
                            {job.company_name} • {job.city || job.work_mode || "India"}
                          </p>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {tags.map((tag: string) => (
                              <span
                                key={tag}
                                className="rounded-md bg-[#F5F8FF] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--mastry-muted)] dark:bg-[#132852]"
                              >
                                {tag.replaceAll("_", " ")}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[var(--mastry-border)] pt-3">
                          {typeof score === "number" ? (
                            <span className="tabular-nums rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62]">
                              {score}% Match
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#0056C8]">
                              Verified
                            </span>
                          )}
                          <Link
                            href={`/dashboard/ai-agent?jobId=${job.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#EBF2FF] px-2.5 py-1 text-[11px] font-bold text-[#0056C8] transition hover:bg-[#0056C8] hover:text-white"
                          >
                            <Bot size={12} /> Tailor
                          </Link>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* Recent Applications */}
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Recent Applications</h3>
                  <Link href="/dashboard/applications" className="text-xs font-bold text-[#0056C8] hover:underline">
                    View tracker →
                  </Link>
                </div>
                {apps.length === 0 ? (
                  <p className="text-sm text-[var(--mastry-muted)]">
                    No applications submitted yet. Launch AI Career Agent to tailor your resume and apply cleanly.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {apps.slice(0, 4).map((app) => (
                      <Link
                        key={app.id}
                        href={`/dashboard/applications/${app.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] px-3.5 py-2.5 transition hover:border-[#0056C8]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold">{app.job_title}</div>
                          <div className="truncate text-xs text-[var(--mastry-muted)]">{app.company_name}</div>
                        </div>
                        <StatusBadge status={app.status} />
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Right Column: Your Career Progress (inline progress bars!), Upcoming, Join Communities */}
            <div className="space-y-4">
              <Card className="space-y-3.5">
                <h3 className="text-base font-extrabold">Your Career Progress</h3>
                <div className="space-y-3">
                  {progressSteps.map((step) => (
                    <Link
                      key={step.label}
                      href={step.href}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl px-1.5 py-1 text-xs transition hover:bg-[#F5F8FF] dark:hover:bg-[#132852]"
                    >
                      <span className="col-span-6 flex items-center gap-2 font-semibold text-[var(--mastry-text)]">
                        <CheckCircle2
                          size={15}
                          className={`shrink-0 ${step.done ? "text-[#138A62]" : "text-[#CBD5E1]"}`}
                        />
                        <span className="truncate">{step.label}</span>
                      </span>
                      <div className="col-span-4 h-1.5 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E325C]">
                        <div
                          className={`h-full rounded-full ${
                            step.done ? "bg-[#0056C8]" : "bg-[#0297ED]/75"
                          }`}
                          style={{ width: `${step.pct}%` }}
                        />
                      </div>
                      <span className="col-span-2 text-right font-bold text-[var(--mastry-muted)]">
                        {step.done ? (
                          <CheckCircle2 size={14} className="ml-auto text-[#138A62]" />
                        ) : (
                          `${step.pct}%`
                        )}
                      </span>
                    </Link>
                  ))}
                </div>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Upcoming</h3>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EBF2FF] text-[#0056C8]">
                    <CalendarDays size={15} />
                  </span>
                </div>
                {interviewApps.length > 0 ? (
                  <div className="space-y-2">
                    {interviewApps.slice(0, 2).map((app) => (
                      <Link
                        key={app.id}
                        href={`/dashboard/applications/${app.id}`}
                        className="block rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-3 transition hover:border-[#0056C8] dark:bg-[#132852]"
                      >
                        <div className="text-xs font-bold text-[#0056C8]">Interview Scheduled</div>
                        <div className="mt-0.5 text-sm font-extrabold">{app.job_title}</div>
                        <div className="text-xs text-[var(--mastry-muted)]">{app.company_name}</div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-3.5 dark:bg-[#132852]">
                    <div className="text-xs font-extrabold">AI Mock Interview Practice</div>
                    <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                      Sharpen technical &amp; HR answers ahead of campus rounds.
                    </p>
                    <Link
                      href="/dashboard/interviews"
                      className="mt-2 inline-block text-xs font-bold text-[#0056C8] hover:underline"
                    >
                      Start practice →
                    </Link>
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Join Communities</h3>
                  <Link href="/community" className="text-xs font-bold text-[#0056C8] hover:underline">
                    View All
                  </Link>
                </div>
                {featuredCommunity ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-3 dark:bg-[#132852]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0056C8] shadow-xs">
                        <Users size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold">{featuredCommunity.name}</div>
                        <div className="tabular-nums text-[11px] text-[var(--mastry-muted)]">
                          {featuredCommunity.members_count} members
                        </div>
                      </div>
                    </div>
                    {featuredCommunity.is_member ? (
                      <Link
                        href={`/community/${featuredCommunity.id}`}
                        className="shrink-0 rounded-lg bg-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        Open
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void joinCommunity(featuredCommunity.id)}
                        className="shrink-0 rounded-lg bg-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                      >
                        Join
                      </button>
                    )}
                  </div>
                ) : (
                  <Link
                    href="/community/create"
                    className="block rounded-xl border border-dashed border-[var(--mastry-border)] p-3 text-center text-xs font-bold text-[#0056C8]"
                  >
                    + Create a Student Server
                  </Link>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
