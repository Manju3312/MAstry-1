"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CheckCircle2,
  Compass,
  FileCheck2,
  GraduationCap,
  MapPin,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { apiFetch, type JobItem, type PublicStats } from "@/lib/api";
import { useRealtimeTopics, useSupabaseTableChanges } from "@/lib/realtime";

const AI_CAPABILITIES = [
  "Resume building & ATS scoring",
  "Job matching & skill roadmaps",
  "Interview coaching",
  "Recruiter tools & analytics",
];

const JOURNEY_STAGES = [
  { step: "01", label: "LEARN", detail: "Ask MAstry AI what skills matter for your target role" },
  { step: "02", label: "SKILL", detail: "Close gaps and refine a verified, ATS-ready resume" },
  { step: "03", label: "APPLY", detail: "Apply to admin-verified jobs with human-approved tailoring" },
  { step: "04", label: "GET HIRED", detail: "Move cleanly through recruiter interviews and offers" },
];

export default function HomePage() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshMarketplace = React.useCallback(async () => {
    try {
      const [statsRes, jobsRes] = await Promise.all([
        apiFetch<PublicStats>("/stats/public", { skipAuth: true }),
        apiFetch<{ items: JobItem[] }>("/jobs?limit=4", { skipAuth: true }),
      ]);
      setStats(statsRes);
      setJobs(jobsRes.items || []);
    } catch {
      // ignore transient network errors
    }
  }, []);

  useRealtimeTopics(["public:marketplace"], (msg) => {
    if (["job.published", "employer.verified", "community.created"].includes(msg.event)) {
      void refreshMarketplace();
    }
  });
  useSupabaseTableChanges(["jobs", "opportunities"], () => {
    void refreshMarketplace();
  });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [statsRes, jobsRes] = await Promise.all([
          apiFetch<PublicStats>("/stats/public", { skipAuth: true }),
          apiFetch<{ items: JobItem[] }>("/jobs?limit=4", { skipAuth: true }),
        ]);
        if (!active) return;
        setStats(statsRes);
        setJobs(jobsRes.items || []);
      } catch {
        // Keep clean fallback state if backend is starting up
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mastry-grid-bg">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#075BCC]/20 bg-white px-4 py-2 text-sm font-bold tracking-wider text-[#075BCC]">
              <span className="h-2 w-2 rounded-full bg-[#079BEA]" />
              LEARN • SKILL • APPLY • GET HIRED
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-[#061A48] sm:text-5xl lg:text-6xl">
              Your career launchpad.{" "}
              <span className="bg-gradient-to-r from-[#075BCC] to-[#079BEA] bg-clip-text text-transparent">
                One unified AI
              </span>
            </h1>

            <p className="text-lg text-[#495A7A]">
              Explore verified jobs, build ATS-ready resumes with{" "}
              <strong className="text-[#061A48]">MAstry AI</strong>, practice interviews, and track
              every application live.
            </p>

            {/* Student Direct Entry Card */}
            <div className="rounded-2xl border border-[#DCE6F5] bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-4 rounded-xl bg-[#F8FAFE] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF7FF] text-[#075BCC]">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#061A48]">
                      Student Account — Sign up with any email
                    </p>
                    <p className="text-xs text-[#5A6B8C]">
                      Verify your profile, tailor your resume with AI, and track applications live.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href="/login"
                    className="rounded-xl border border-[#DCE6F5] bg-white px-4 py-2.5 text-sm font-bold text-[#061A48] hover:bg-[#EFF7FF]"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    className="mastry-ribbon-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white hover:opacity-95"
                  >
                    Join <ArrowRight className="ml-1.5 inline h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/ai"
                className="mastry-ribbon-gradient inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow-md hover:opacity-95"
              >
                <Sparkles className="h-4 w-4" />
                Try MAstry AI
              </Link>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6F5] bg-white px-6 py-3 text-sm font-bold text-[#061A48] hover:bg-[#EFF7FF]"
              >
                Browse Jobs <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Stats Card */}
          <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 shadow-lg">
            <div className="mb-6">
              <h2 className="text-xl font-extrabold text-[#061A48]">Platform Stats</h2>
              <p className="text-sm text-[#5A6B8C]">Live marketplace data</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#DCE6F5] bg-[#EFF7FF]/70 p-4">
                <BriefcaseBusiness className="mb-2 h-5 w-5 text-[#075BCC]" />
                <p className="font-mono text-3xl font-extrabold text-[#061A48]">
                  {loading ? "—" : (stats?.verified_jobs ?? 0)}
                </p>
                <p className="text-xs font-semibold text-[#5A6B8C]">Verified Jobs</p>
              </div>
              <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-4">
                <BadgeCheck className="mb-2 h-5 w-5 text-[#079BEA]" />
                <p className="font-mono text-3xl font-extrabold text-[#061A48]">
                  {loading ? "—" : (stats?.verified_employers ?? 0)}
                </p>
                <p className="text-xs font-semibold text-[#5A6B8C]">Verified Employers</p>
              </div>
              <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-4">
                <Compass className="mb-2 h-5 w-5 text-[#075BCC]" />
                <p className="font-mono text-3xl font-extrabold text-[#061A48]">
                  {loading ? "—" : (stats?.opportunities ?? 0)}
                </p>
                <p className="text-xs font-semibold text-[#5A6B8C]">Opportunities</p>
              </div>
              <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-4">
                <Users className="mb-2 h-5 w-5 text-[#079BEA]" />
                <p className="font-mono text-3xl font-extrabold text-[#061A48]">
                  {loading ? "—" : (stats?.students ?? 0)}
                </p>
                <p className="text-xs font-semibold text-[#5A6B8C]">Members</p>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="mb-3 text-sm font-bold text-[#061A48]">MAstry AI Capabilities</h3>
              <div className="space-y-2">
                {AI_CAPABILITIES.map((cap) => (
                  <div
                    key={cap}
                    className="flex items-center gap-2 rounded-lg border border-[#EEF3FB] bg-[#F8FAFE] px-3 py-2 text-sm text-[#111F3F]"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#079BEA]" />
                    {cap}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Journey Stages */}
      <section className="border-y border-[#DCE6F5] bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {JOURNEY_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="rounded-2xl border border-[#EEF3FB] bg-[#F8FAFE] p-6 hover:border-[#075BCC]/30"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-[#079BEA]">{stage.step}</span>
                <span className="text-sm font-extrabold tracking-widest text-[#061A48]">
                  {stage.label}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#5A6B8C]">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Latest Jobs */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-[#075BCC]">Live Marketplace</p>
            <h2 className="mt-1 text-2xl font-extrabold text-[#061A48]">Latest Verified Opportunities</h2>
          </div>
          <Link
            href="/jobs"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#075BCC] hover:underline"
          >
            View all jobs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {loading ? (
            [1, 2].map((n) => (
              <div key={n} className="h-40 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white p-5" />
            ))
          ) : jobs.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[#C7D7EE] bg-white p-12 text-center">
              <FileCheck2 className="mx-auto h-12 w-12 text-[#075BCC]" />
              <p className="mt-4 text-base font-bold text-[#061A48]">No live jobs published right now</p>
              <p className="mt-2 text-sm text-[#5A6B8C]">
                Check back soon or prepare your resume and interview skills with MAstry AI.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  href="/ai"
                  className="mastry-ribbon-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white"
                >
                  Prepare with MAstry AI
                </Link>
                <Link
                  href="/signup"
                  className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-5 py-2.5 text-sm font-bold text-[#061A48]"
                >
                  Create Student Account
                </Link>
              </div>
            </div>
          ) : (
            jobs.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.slug || job.id}`}
                className="group rounded-2xl border border-[#DCE6F5] bg-white p-6 transition hover:border-[#075BCC]/50 hover:shadow-md"
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#5A6B8C]">
                      <span>{job.company_name}</span>
                      {job.company_verified && <BadgeCheck className="h-4 w-4 text-[#079BEA]" />}
                    </div>
                    <h3 className="mt-1 text-xl font-bold text-[#061A48] group-hover:text-[#075BCC]">
                      {job.title}
                    </h3>
                  </div>
                  <span className="rounded-lg bg-[#EFF7FF] px-3 py-1.5 text-xs font-bold uppercase text-[#075BCC]">
                    {job.employment_type.replace("_", " ")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-sm text-[#5A6B8C]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-[#079BEA]" />
                    {job.city || job.country} · {job.work_mode}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Target className="h-4 w-4 text-[#075BCC]" />
                    {job.required_skills.slice(0, 3).join(", ") || "All skills"}
                  </span>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
