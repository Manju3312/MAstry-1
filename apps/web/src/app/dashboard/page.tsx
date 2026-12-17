"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bookmark,
  Bot,
  CalendarDays,
  CheckCircle2,
  Circle,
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
      setNotice(res.saved ? "Saved to your bookmarks." : "Removed from saved jobs.");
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
      setNotice("Joined community server.");
    } catch {
      setNotice("Unable to join community right now.");
    }
  }

  const firstName = (profile?.full_name || "Student").trim().split(/\s+/)[0];
  const shortlistedCount = apps.filter((a) => a.status === "shortlisted").length;
  const interviewApps = apps.filter((a) => a.status === "interview");
  const completionPercent = profile?.completion_percent ?? 0;

  const progressSteps = [
    {
      label: "Complete Profile",
      done: Boolean(profile?.degree && (profile?.skills?.length || 0) > 0),
      href: "/dashboard/profile/edit",
    },
    {
      label: "Upload Resume",
      done: Boolean(profile?.default_resume),
      href: "/dashboard/resume/upload",
    },
    {
      label: "Add Projects",
      done: (profile?.projects?.length || 0) > 0,
      href: "/dashboard/profile/edit",
      meta: `${profile?.projects?.length || 0}`,
    },
    {
      label: "Verify College & Email",
      done: Boolean(profile?.email_verified && profile?.college_name),
      href: "/dashboard/profile/edit",
    },
  ];

  const featuredCommunity = communities.find((c) => !c.is_member) || communities[0];

  return (
    <WorkspaceShell
      area="student"
      title="Student Dashboard"
      subtitle="AI Career Agent, verified opportunities, tailored resumes, and community hubs."
    >
      {loading ? (
        <LoadingBlock label="Preparing your career workspace..." />
      ) : (
        <div className="space-y-6">
          {/* Greeting */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[var(--mastry-text)] sm:text-[26px]">
                Hey {firstName},
              </h2>
              <p className="mt-0.5 text-sm text-[var(--mastry-muted)]">
                Let&apos;s take the next step in your career journey.
              </p>
            </div>
            {notice && (
              <span className="rounded-full bg-[#138A62]/12 px-3 py-1 text-xs font-semibold text-[#138A62]">
                {notice}
              </span>
            )}
          </div>

          {/* Signature Blue AI Career Agent Hero Banner */}
          <RoleHeroBanner
            title="Your AI Career Agent is Ready"
            description="Find the best opportunities, tailor your default resume to each job description, and prepare applications for your approval."
            primaryCta={{ label: "Try AI Agent", href: "/dashboard/ai-agent" }}
            secondaryCta={{ label: "+ How it works", href: "/how-it-works" }}
            badgeIcon={<Bot size={40} strokeWidth={1.9} />}
            badgeLabel="MAstry AI"
            quickActions={[
              { label: "Find Jobs", href: "/dashboard/jobs", icon: <Search size={14} /> },
              { label: "Tailor Resume", href: "/dashboard/resume/builder", icon: <FileText size={14} /> },
              { label: "Auto Prepare", href: "/dashboard/ai-agent", icon: <Sparkles size={14} /> },
              { label: "Track Status", href: "/dashboard/applications", icon: <ClipboardCheck size={14} /> },
            ]}
          />

          {/* 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/dashboard/applications" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0056C8]">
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
                <CircularProgress percent={completionPercent} size={50} strokeWidth={5} />
                <div>
                  <div className="tabular-nums text-2xl font-extrabold text-[var(--mastry-text)]">
                    {completionPercent}%
                  </div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Profile Complete</div>
                </div>
              </Card>
            </Link>
          </div>

          {/* Lower Split Grid: Recommended Jobs (left 2 cols) + Career Progress / Upcoming / Communities (right col) */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold tracking-tight">Recommended for You</h3>
                <Link href="/dashboard/jobs" className="text-xs font-bold text-[#0056C8] hover:underline">
                  View All →
                </Link>
              </div>

              {jobs.length === 0 ? (
                <EmptyState
                  title="No verified openings published yet"
                  description="Verified employers publish internships and graduate roles here. Complete your profile and default resume so AI matching is ready."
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
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF8FF] text-base font-extrabold text-[#0056C8]">
                              {companyInitial}
                            </div>
                            <button
                              type="button"
                              onClick={() => void toggleSave(job.id)}
                              aria-label="Save job"
                              className={`rounded-lg p-1.5 transition ${
                                isSaved
                                  ? "bg-[#EFF8FF] text-[#0056C8]"
                                  : "text-[var(--mastry-muted)] hover:bg-[var(--mastry-bg)]"
                              }`}
                            >
                              <Bookmark size={15} fill={isSaved ? "currentColor" : "none"} />
                            </button>
                          </div>

                          <Link
                            href={`/dashboard/jobs/${job.id}`}
                            className="mt-3 block truncate text-sm font-extrabold text-[var(--mastry-text)] hover:text-[#0056C8]"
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
                                className="rounded-md bg-[var(--mastry-bg)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--mastry-muted)]"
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
                            <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0056C8]">
                              Verified
                            </span>
                          )}
                          <Link
                            href={`/dashboard/ai-agent?jobId=${job.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#EFF8FF] px-2.5 py-1 text-[11px] font-bold text-[#0056C8] hover:bg-[#0056C8] hover:text-white"
                          >
                            <Bot size={12} /> Tailor
                          </Link>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* Recent Applications Strip */}
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Recent Applications</h3>
                  <Link href="/dashboard/applications" className="text-xs font-bold text-[#0056C8] hover:underline">
                    View tracker →
                  </Link>
                </div>
                {apps.length === 0 ? (
                  <p className="text-sm text-[var(--mastry-muted)]">
                    No applications submitted yet. Launch your AI Career Agent to tailor your resume and apply cleanly.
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

            {/* Right Rail */}
            <div className="space-y-4">
              <Card className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Your Career Progress</h3>
                  <span className="tabular-nums text-xs font-bold text-[#0056C8]">{completionPercent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--mastry-bg)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0056C8] to-[#0297ED] transition-all"
                    style={{ width: `${completionPercent}%` }}
                  />
                </div>
                <div className="space-y-2.5 pt-1">
                  {progressSteps.map((step) => (
                    <Link
                      key={step.label}
                      href={step.href}
                      className="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold transition hover:bg-[var(--mastry-bg)]"
                    >
                      <span className="flex items-center gap-2 text-[var(--mastry-text)]">
                        {step.done ? (
                          <CheckCircle2 size={16} className="shrink-0 text-[#138A62]" />
                        ) : (
                          <Circle size={16} className="shrink-0 text-[var(--mastry-muted)]" />
                        )}
                        <span>{step.label}</span>
                      </span>
                      <span className="text-[11px] font-bold text-[var(--mastry-muted)]">
                        {step.done ? "Done" : step.meta ? `${step.meta} added` : "Pending"}
                      </span>
                    </Link>
                  ))}
                </div>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Upcoming</h3>
                  <CalendarDays size={16} className="text-[#0056C8]" />
                </div>
                {interviewApps.length > 0 ? (
                  <div className="space-y-2">
                    {interviewApps.slice(0, 2).map((app) => (
                      <Link
                        key={app.id}
                        href={`/dashboard/applications/${app.id}`}
                        className="block rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)]/60 p-3 transition hover:border-[#0056C8]"
                      >
                        <div className="text-xs font-bold text-[#0056C8]">Interview Stage</div>
                        <div className="mt-0.5 text-sm font-bold">{app.job_title}</div>
                        <div className="text-xs text-[var(--mastry-muted)]">{app.company_name}</div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)]/60 p-3">
                    <div className="text-xs font-bold text-[var(--mastry-text)]">Practice AI Mock Interviews</div>
                    <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                      Prepare for upcoming campus and company rounds with instant rubric scoring.
                    </p>
                    <Link
                      href="/dashboard/interviews"
                      className="mt-2 inline-block text-xs font-bold text-[#0056C8] hover:underline"
                    >
                      Start practice session →
                    </Link>
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">Join Communities</h3>
                  <Link href="/community" className="text-xs font-bold text-[#0056C8] hover:underline">
                    Explore
                  </Link>
                </div>
                {featuredCommunity ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)]/60 p-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0056C8]">
                        <Users size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[var(--mastry-text)]">
                          {featuredCommunity.name}
                        </div>
                        <div className="tabular-nums text-[11px] text-[var(--mastry-muted)]">
                          {featuredCommunity.members_count} members
                        </div>
                      </div>
                    </div>
                    {featuredCommunity.is_member ? (
                      <Link
                        href={`/community/${featuredCommunity.id}`}
                        className="shrink-0 rounded-lg bg-[#0056C8] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Open
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void joinCommunity(featuredCommunity.id)}
                        className="shrink-0 rounded-lg bg-[#0056C8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                      >
                        Join
                      </button>
                    )}
                  </div>
                ) : (
                  <Link
                    href="/community/create"
                    className="block rounded-xl border border-dashed border-[var(--mastry-border)] p-3 text-center text-xs font-semibold text-[#0056C8]"
                  >
                    + Start a Peer Community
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
