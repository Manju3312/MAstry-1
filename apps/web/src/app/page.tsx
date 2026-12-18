"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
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

const UNIFIED_AI_CAPABILITIES = [
  "Resume building, ATS scoring & job-specific tailoring",
  "Verified job matching & skill-gap roadmaps",
  "Technical & HR interview coaching",
  "Recruiter JD drafting, candidate summaries & pipeline analytics",
];

const JOURNEY_STAGES = [
  { step: "01", label: "LEARN", detail: "Ask MAstry AI what skills matter for your target role" },
  { step: "02", label: "SKILL", detail: "Close gaps and refine a verified, ATS-ready resume" },
  { step: "03", label: "APPLY", detail: "Apply to admin-verified jobs with human-approved tailoring" },
  { step: "04", label: "GET HIRED", detail: "Move cleanly through recruiter interviews and offers" },
];

export default function HomePage() {
  const [roleView, setRoleView] = useState<"student" | "recruiter">("student");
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
      {/* Split Architectural Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-14 pt-10 sm:px-6 lg:px-8 lg:pt-14">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#075BCC]/20 bg-white px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#075BCC] shadow-xs">
              <span className="h-2 w-2 rounded-full bg-[#079BEA]" />
              LEARN • SKILL • APPLY • GET HIRED
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-[#061A48] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
              Two verified roles.{" "}
              <span className="bg-gradient-to-r from-[#075BCC] to-[#079BEA] bg-clip-text text-transparent">
                One unified AI
              </span>{" "}
              from resume to offer.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[#495A7A] sm:text-lg">
              MAstry connects <strong className="text-[#061A48]">Students</strong> and{" "}
              <strong className="text-[#061A48]">Recruiters</strong> in one verified talent marketplace—with
              one single MAstry AI for resume scoring, tailoring, job discovery, interviews, and hiring pipelines.
            </p>

            {/* 2-Role Interactive Selector */}
            <div className="rounded-2xl border border-[#DCE6F5] bg-white p-2 shadow-sm">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRoleView("student")}
                  className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    roleView === "student"
                      ? "bg-[#061A48] text-white shadow-xs"
                      : "text-[#495A7A] hover:bg-[#EFF7FF] hover:text-[#061A48]"
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  For Students
                </button>
                <button
                  type="button"
                  onClick={() => setRoleView("recruiter")}
                  className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    roleView === "recruiter"
                      ? "bg-[#075BCC] text-white shadow-xs"
                      : "text-[#495A7A] hover:bg-[#EFF7FF] hover:text-[#061A48]"
                  }`}
                >
                  <Building2 className="h-4 w-4" />
                  For Recruiters
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-4 rounded-xl bg-[#F8FAFE] p-4 sm:flex-row sm:items-center sm:justify-between">
                {roleView === "student" ? (
                  <>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#061A48]">
                        Sign up with any personal or college email
                      </p>
                      <p className="text-xs text-[#5A6B8C]">
                        Verify your profile, ask MAstry AI to audit &amp; tailor your resume, and track every application.
                      </p>
                    </div>
                    <Link
                      href="/signup?role=student"
                      className="mastry-ribbon-gradient inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                    >
                      Join as Student <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#061A48]">
                        Professional company email required
                      </p>
                      <p className="text-xs text-[#5A6B8C]">
                        Post verified openings, run structured hiring pipelines, and draft JDs with MAstry AI.
                      </p>
                    </div>
                    <Link
                      href="/signup?role=recruiter"
                      className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#061A48] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#075BCC]"
                    >
                      Join as Recruiter <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/ai"
                className="mastry-ribbon-gradient inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-md transition hover:opacity-95"
              >
                <Sparkles className="h-4 w-4" />
                Open Unified MAstry AI
              </Link>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6F5] bg-white px-5 py-3 text-sm font-bold text-[#061A48] hover:border-[#075BCC]/40 hover:bg-[#EFF7FF]"
              >
                Browse Verified Jobs
                <ArrowRight className="h-4 w-4 text-[#075BCC]" />
              </Link>
            </div>
          </div>

          {/* Right Column: Live Platform & Single AI Command Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#DCE6F5] bg-white p-6 shadow-lg shadow-[#061A48]/5">
              <div className="flex items-center justify-between border-b border-[#EEF3FB] pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#075BCC]">
                    One AI • Every Workflow
                  </p>
                  <h2 className="text-lg font-extrabold text-[#061A48]">MAstry AI Command</h2>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF7FF] px-3 py-1 text-xs font-bold text-[#075BCC]">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Live API
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {UNIFIED_AI_CAPABILITIES.map((cap) => (
                  <div
                    key={cap}
                    className="flex items-start gap-2.5 rounded-xl border border-[#EEF3FB] bg-[#F8FAFE] px-3.5 py-2.5 text-xs font-medium text-[#111F3F]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#079BEA]" />
                    <span>{cap}</span>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#DCE6F5] bg-[#EFF7FF]/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#5A6B8C]">
                    <BriefcaseBusiness className="h-4 w-4 text-[#075BCC]" />
                    Verified Jobs
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#061A48]">
                    {loading ? "—" : (stats?.verified_jobs ?? 0)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#5A6B8C]">
                    <BadgeCheck className="h-4 w-4 text-[#079BEA]" />
                    Verified Employers
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#061A48]">
                    {loading ? "—" : (stats?.verified_employers ?? 0)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#5A6B8C]">
                    <Compass className="h-4 w-4 text-[#075BCC]" />
                    Opportunities
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#061A48]">
                    {loading ? "—" : (stats?.opportunities ?? 0)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#5A6B8C]">
                    <Users className="h-4 w-4 text-[#079BEA]" />
                    Members
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#061A48]">
                    {loading ? "—" : (stats?.students ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Stage Launchpad Rail */}
      <section className="border-y border-[#DCE6F5] bg-white">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {JOURNEY_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="rounded-2xl border border-[#EEF3FB] bg-[#F8FAFE] p-4 transition hover:border-[#075BCC]/30"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#079BEA]">{stage.step}</span>
                <span className="text-xs font-extrabold tracking-widest text-[#061A48]">
                  {stage.label}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#5A6B8C]">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Verified Jobs Preview */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#075BCC]">
              Live Marketplace
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-[#061A48]">
              Latest Verified Opportunities
            </h2>
          </div>
          <Link
            href="/jobs"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#075BCC] hover:underline"
          >
            View all jobs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {loading ? (
            [1, 2].map((n) => (
              <div
                key={n}
                className="h-40 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white p-5"
              />
            ))
          ) : jobs.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[#C7D7EE] bg-white p-8 text-center">
              <FileCheck2 className="mx-auto h-8 w-8 text-[#075BCC]" />
              <p className="mt-3 text-sm font-bold text-[#061A48]">
                No live jobs published right now
              </p>
              <p className="mt-1 text-xs text-[#5A6B8C]">
                Recruiters with verified company emails can publish openings after verification, or explore MAstry AI to prepare your resume meanwhile.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <Link
                  href="/ai"
                  className="mastry-ribbon-gradient rounded-xl px-4 py-2 text-xs font-bold text-white"
                >
                  Prepare with MAstry AI
                </Link>
                <Link
                  href="/signup?role=recruiter"
                  className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2 text-xs font-bold text-[#061A48]"
                >
                  Post as Recruiter
                </Link>
              </div>
            </div>
          ) : (
            jobs.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.slug || job.id}`}
                className="group rounded-2xl border border-[#DCE6F5] bg-white p-5 transition hover:border-[#075BCC]/50 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#5A6B8C]">
                      <span>{job.company_name}</span>
                      {job.company_verified && (
                        <BadgeCheck className="h-3.5 w-3.5 text-[#079BEA]" />
                      )}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-[#061A48] group-hover:text-[#075BCC]">
                      {job.title}
                    </h3>
                  </div>
                  <span className="rounded-lg bg-[#EFF7FF] px-2.5 py-1 text-[11px] font-bold uppercase text-[#075BCC]">
                    {job.employment_type.replace("_", " ")}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#5A6B8C]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#079BEA]" />
                    {job.city || job.country} · {job.work_mode}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Target className="h-3.5 w-3.5 text-[#075BCC]" />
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
