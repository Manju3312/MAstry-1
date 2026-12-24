"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  FileCheck2,
  MapPin,
  Sparkles,
  Target,
} from "lucide-react";
import { apiFetch, type JobItem } from "@/lib/api";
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
  { step: "03", label: "APPLY", detail: "Apply to verified jobs with human-approved tailoring" },
  { step: "04", label: "GET HIRED", detail: "Move cleanly through recruiter interviews and offers" },
];

export default function HomePage() {
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshMarketplace = React.useCallback(async () => {
    try {
      const jobsRes = await apiFetch<{ items: JobItem[] }>("/jobs?limit=4", { skipAuth: true });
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
        const jobsRes = await apiFetch<{ items: JobItem[] }>("/jobs?limit=4", { skipAuth: true });
        if (!active) return;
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
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-14 pt-16 sm:px-6 lg:px-8 lg:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#075BCC]/20 bg-white px-4 py-1.5 text-xs font-bold tracking-wider text-[#075BCC]">
            <span className="h-2 w-2 rounded-full bg-[#079BEA]" />
            LEARN · SKILL · APPLY · GET HIRED
          </div>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-[#061A48] sm:text-5xl lg:text-6xl">
            Your career launchpad.{" "}
            <span className="bg-gradient-to-r from-[#075BCC] to-[#079BEA] bg-clip-text text-transparent">
              One unified AI
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[#495A7A]">
            Explore verified jobs, build ATS-ready resumes with{" "}
            <strong className="text-[#061A48]">MAstry AI</strong>, practice interviews, and track
            every application — all in one place.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/signup"
              className="mastry-ribbon-gradient inline-flex items-center gap-2 rounded-xl px-7 py-3 text-sm font-bold text-white shadow-md hover:opacity-95"
            >
              Join free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/ai"
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6F5] bg-white px-7 py-3 text-sm font-bold text-[#061A48] hover:bg-[#EFF7FF]"
            >
              <Sparkles className="h-4 w-4 text-[#075BCC]" />
              Try MAstry AI
            </Link>
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 px-4 py-3 text-sm font-bold text-[#075BCC] hover:underline"
            >
              Browse jobs <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <p className="mt-4 text-xs text-[#5A6B8C]">
            Already have an account?{" "}
            <Link href="/login" className="font-bold text-[#075BCC] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </section>

      {/* Journey */}
      <section className="border-y border-[#DCE6F5] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-[#075BCC]">How it works</p>
            <h2 className="mt-1 text-2xl font-extrabold text-[#061A48]">From learner to hired</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {JOURNEY_STAGES.map((stage) => (
              <div
                key={stage.step}
                className="rounded-2xl border border-[#EEF3FB] bg-[#F8FAFE] p-6 transition hover:border-[#075BCC]/30"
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
        </div>
      </section>

      {/* AI capabilities */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-[#DCE6F5] bg-gradient-to-br from-[#061A48] to-[#0B2A63] p-8 text-white sm:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold tracking-wider text-[#79C4F2]">
                <Sparkles className="h-3.5 w-3.5" />
                MASTRY AI
              </div>
              <h2 className="mt-4 text-2xl font-extrabold sm:text-3xl">
                Your career copilot, not just a chatbot
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#C7D7EE]">
                MAstry AI reads your resume, scores it against real job requirements, tailors
                applications, and preps you for interviews — with recruiter-grade tools on the
                other side.
              </p>
              <Link
                href="/ai"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#075BCC] hover:bg-[#EFF7FF]"
              >
                Explore MAstry AI <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {AI_CAPABILITIES.map((cap) => (
                <li
                  key={cap}
                  className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-[#EAF2FF]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#79C4F2]" />
                  {cap}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Latest jobs */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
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

      {/* Employer CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-[#DCE6F5] bg-[#EFF7FF]/60 p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#075BCC] shadow-sm">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#061A48]">Hiring? Post verified jobs</h2>
              <p className="mt-1 max-w-xl text-sm text-[#5A6B8C]">
                Reach thousands of verified students with AI-matched candidates, structured
                applications, and interview scheduling — all in one dashboard.
              </p>
            </div>
          </div>
          <Link
            href="/signup"
            className="mastry-ribbon-gradient inline-flex shrink-0 items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white hover:opacity-95"
          >
            Start hiring <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
