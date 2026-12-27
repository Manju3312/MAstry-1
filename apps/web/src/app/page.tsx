"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  ChevronRight,
  Code2,
  Compass,
  FileCheck2,
  GraduationCap,
  Home,
  Laptop,
  Lock,
  MapPin,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { apiFetch, type JobItem } from "@/lib/api";
import { useRealtimeTopics, useSupabaseTableChanges } from "@/lib/realtime";

const QUICK_CATEGORIES = [
  { label: "Remote", href: "/jobs/remote", icon: Home, tone: "bg-[#EEF4FF] text-[#275DF5]" },
  { label: "Hybrid", href: "/jobs/hybrid", icon: Laptop, tone: "bg-[#FFF3E6] text-[#D96B27]" },
  { label: "Onsite", href: "/jobs/onsite", icon: Building2, tone: "bg-[#EDFBF4] text-[#0E8A55]" },
  { label: "Internships", href: "/opportunities/internships", icon: GraduationCap, tone: "bg-[#F5F0FF] text-[#6B46C1]" },
  { label: "Fellowships", href: "/opportunities/fellowships", icon: Award, tone: "bg-[#FDF6E3] text-[#9A6F00]" },
  { label: "Hackathons", href: "/opportunities/hackathons", icon: Trophy, tone: "bg-[#FFF0F3] text-[#D6336C]" },
  { label: "Resume Studio", href: "/ai/resumes", icon: FileCheck2, tone: "bg-[#EEF4FF] text-[#275DF5]" },
  { label: "Community", href: "/community", icon: MessageSquareText, tone: "bg-[#EDFBF4] text-[#0E8A55]" },
];

const PLATFORM_PILLARS = [
  {
    icon: BriefcaseBusiness,
    title: "Verified Talent Acquisition",
    desc: "Organizations publish verified requisitions with structured eligibility criteria, skill requirements, and screening questions.",
    href: "/jobs",
    cta: "Explore Positions",
    accent: "bg-[#EEF4FF] text-[#275DF5]",
  },
  {
    icon: FileCheck2,
    title: "ATS-Optimized Resumes",
    desc: "Maintain a master profile and generate role-specific resumes aligned to each job description in PDF and Word (.docx).",
    href: "/ai/resumes",
    cta: "Resume Studio",
    accent: "bg-[#FDF6E3] text-[#9A6F00]",
  },
  {
    icon: MessageSquareText,
    title: "Professional Community",
    desc: "Dedicated channels for sharing verified openings, technical insights, proposals, interview debriefs, and preparation notes.",
    href: "/community",
    cta: "Enter Community",
    accent: "bg-[#EDFBF4] text-[#0E8A55]",
  },
  {
    icon: Code2,
    title: "Unified MHAstry AI",
    desc: "Authoritative guidance across career strategy, academic disciplines, and technical problem-solving tailored to your goals.",
    href: "/ai",
    cta: "Launch MHAstry AI",
    accent: "bg-[#121224] text-white",
  },
];

const JOURNEY_STAGES = [
  { step: "01", label: "PUBLISH & VERIFY", detail: "Verified employers post requisitions with defined competencies, eligibility criteria, and screening questions." },
  { step: "02", label: "ALIGN & OPTIMIZE", detail: "Candidates tailor resumes to the target job description for accurate, ATS-compliant PDF and Word exports." },
  { step: "03", label: "EVALUATE & SHORTLIST", detail: "Hiring teams rank qualified applicants using ATS alignment and keyword relevance with full human oversight." },
  { step: "04", label: "DEVELOP & COLLABORATE", detail: "Leverage MHAstry AI for continuous learning and exchange opportunities and insights in the Community." },
];

const AI_HIGHLIGHTS = [
  { icon: GraduationCap, title: "Career & Academic Advisory", text: "Structured guidance across academic disciplines, exam readiness, and long-term career planning." },
  { icon: Code2, title: "Applied Technical Guidance", text: "Structured explanations, debugging assistance, architecture walkthroughs, and problem-solving support." },
  { icon: FileCheck2, title: "Role-Specific Resume Alignment", text: "Maps verified experience to job description keywords with zero fabrication—PDF and Word export." },
  { icon: Users, title: "AI-Assisted Talent Shortlisting", text: "Ranks applicants by ATS score and eligibility criteria while final decisions remain human-led." },
];

const TRUST_STANDARDS = [
  { icon: ShieldCheck, title: "Verified Organizations", text: "Every employer profile and job requisition undergoes administrative review prior to publication." },
  { icon: FileCheck2, title: "Factual Resume Alignment", text: "Tailored documents map verified qualifications to role criteria without inventing skills or experience." },
  { icon: Users, title: "Human-Led Decisions", text: "AI shortlisting serves strictly as an advisory benchmark; final hiring decisions remain with your team." },
  { icon: Lock, title: "Role-Scoped Security", text: "Candidate profiles, resumes, and recruiter records remain strictly isolated by authenticated role." },
];

export default function HomePage() {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMode, setSearchMode] = useState("");
  const [searchCity, setSearchCity] = useState("");

  const refreshMarketplace = React.useCallback(async () => {
    try {
      const jobsRes = await apiFetch<{ items: JobItem[] }>("/jobs?limit=5", { skipAuth: true });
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
        const jobsRes = await apiFetch<{ items: JobItem[] }>("/jobs?limit=5", { skipAuth: true });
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

  function handleHeroSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (searchMode) params.set("work_mode", searchMode);
    if (searchCity.trim()) params.set("city", searchCity.trim());
    const qs = params.toString();
    router.push(qs ? `/jobs?${qs}` : "/jobs");
  }

  return (
    <div className="mastry-grid-bg">
      {/* Naukri-Style Centered Search Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 lg:px-8 lg:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mhastry-gold-pill inline-flex items-center gap-2 rounded-full px-4 py-1 text-[11px] font-extrabold tracking-[0.14em]">
            <span className="h-2 w-2 rounded-full bg-[#E0B03C]" />
            BRIDGING TALENT &amp; OPPORTUNITIES
          </div>

          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-[#121224] sm:text-5xl">
            Find your next career opportunity
          </h1>
          <p className="mt-3 text-base text-[#474D6A] sm:text-lg">
            Verified Hiring, Professional Community &amp;{" "}
            <span className="font-bold text-[#275DF5]">One Unified AI</span>
          </p>
        </div>

        {/* Iconic Naukri Pill Search Bar */}
        <form
          onSubmit={handleHeroSearch}
          className="naukri-search-bar mx-auto mt-8 flex max-w-4xl flex-col gap-2 rounded-3xl border border-[#E7E7F1] bg-white p-2.5 sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:py-2 sm:pl-6 sm:pr-2"
        >
          <div className="flex flex-1 items-center gap-2.5 px-3 py-2 sm:px-0">
            <Search className="h-5 w-5 shrink-0 text-[#717B9E]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Enter role, skill, or company"
              className="w-full bg-transparent text-sm font-medium text-[#121224] placeholder:text-[#717B9E] outline-none"
            />
          </div>

          <div className="hidden h-7 w-px bg-[#E7E7F1] sm:block sm:mx-4" />

          <select
            value={searchMode}
            onChange={(e) => setSearchMode(e.target.value)}
            aria-label="Work mode"
            className="rounded-xl bg-[#F7F8FA] px-3 py-2.5 text-sm font-medium text-[#474D6A] outline-none sm:w-36 sm:bg-transparent sm:px-1"
          >
            <option value="">All modes</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">Onsite</option>
          </select>

          <div className="hidden h-7 w-px bg-[#E7E7F1] sm:block sm:mx-4" />

          <div className="flex items-center gap-2 px-3 py-2 sm:w-44 sm:px-0">
            <MapPin className="h-4 w-4 shrink-0 text-[#717B9E]" />
            <input
              type="text"
              value={searchCity}
              onChange={(e) => setSearchCity(e.target.value)}
              placeholder="Enter location"
              className="w-full bg-transparent text-sm font-medium text-[#121224] placeholder:text-[#717B9E] outline-none"
            />
          </div>

          <button
            type="submit"
            className="rounded-full bg-[#275DF5] px-8 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E4AD4]"
          >
            Search
          </button>
        </form>

        {/* Quick Action Row (preserves Sign in / Join MHAstry invariants cleanly) */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#474D6A]">
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#121224] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#275DF5]"
          >
            Join MHAstry <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/ai"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7F1] bg-white px-5 py-2 text-xs font-bold text-[#121224] transition hover:border-[#275DF5] hover:text-[#275DF5]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#E0B03C]" />
            Launch MHAstry AI
          </Link>
          <span className="text-[#717B9E]">
            Already registered?{" "}
            <Link href="/login" className="font-bold text-[#275DF5] hover:underline">
              Sign in
            </Link>
          </span>
        </div>

        {/* Naukri-Style Category Shortcut Pills */}
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {QUICK_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={cat.label}
                href={cat.href}
                className="naukri-card group flex flex-col items-center gap-2.5 rounded-2xl px-3 py-4 text-center"
              >
                <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${cat.tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#121224] group-hover:text-[#275DF5]">
                  {cat.label}
                  <ChevronRight className="h-3 w-3 text-[#717B9E] transition group-hover:translate-x-0.5 group-hover:text-[#275DF5]" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Main Content Container (Naukri modular white sections) */}
      <div className="mx-auto max-w-7xl space-y-10 px-4 pb-16 sm:px-6 lg:px-8">
        {/* Core Capabilities Row */}
        <section>
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[#121224] sm:text-2xl">
                Accelerate your career with MHAstry
              </h2>
              <p className="mt-1 text-sm text-[#474D6A]">
                Integrated hiring, resume optimization, community collaboration, and unified AI intelligence.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <Link
                  key={pillar.title}
                  href={pillar.href}
                  className="naukri-card group flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${pillar.accent}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-base font-extrabold text-[#121224] group-hover:text-[#275DF5]">
                      {pillar.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#474D6A]">{pillar.desc}</p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#275DF5]">
                    {pillar.cta} <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Naukri-Style Pastel AI Spotlight Banner */}
        <section className="overflow-hidden rounded-3xl border border-[#E7E7F1] bg-gradient-to-r from-[#FFF8F1] via-white to-[#EEF4FF] p-6 shadow-xs sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#121224] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F6D67B]">
                <Sparkles className="h-3.5 w-3.5" />
                MHAstry AI Suite
              </span>
              <h2 className="mt-4 text-2xl font-extrabold text-[#121224] sm:text-3xl">
                Stand out to employers with unified intelligence
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#474D6A]">
                Prepare ATS-aligned PDF and Word resumes, advance your technical readiness, and
                enable hiring teams to shortlist qualified candidates transparently.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/ai"
                  className="inline-flex items-center gap-2 rounded-full bg-[#275DF5] px-6 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#1E4AD4]"
                >
                  Open MHAstry AI <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/ai/resumes"
                  className="inline-flex items-center gap-2 rounded-full border border-[#275DF5] bg-white px-5 py-2.5 text-sm font-bold text-[#275DF5] hover:bg-[#F1F5FF]"
                >
                  Resume Studio
                </Link>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {AI_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-[#E7E7F1] bg-white p-4 shadow-[0_2px_10px_rgba(18,18,36,0.03)]"
                  >
                    <Icon className="h-5 w-5 text-[#275DF5]" />
                    <p className="mt-2 text-sm font-bold text-[#121224]">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#474D6A]">{item.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Latest Verified Opportunities (Naukri Stacked Horizontal Feed) */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[#121224] sm:text-2xl">
                Latest Verified Positions
              </h2>
              <p className="mt-1 text-sm text-[#474D6A]">
                Reviewed by MHAstry administrators before publication.
              </p>
            </div>
            <Link
              href="/jobs"
              className="inline-flex items-center gap-1 rounded-full border border-[#E7E7F1] bg-white px-4 py-2 text-xs font-bold text-[#275DF5] hover:border-[#275DF5]"
            >
              View all jobs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {loading ? (
              [1, 2, 3].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-2xl border border-[#E7E7F1] bg-white p-5" />
              ))
            ) : jobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CFD6EA] bg-white p-10 text-center">
                <Compass className="mx-auto h-10 w-10 text-[#275DF5]" />
                <p className="mt-3 text-base font-bold text-[#121224]">No active positions available at this time</p>
                <p className="mt-1 text-sm text-[#474D6A]">
                  New verified requisitions are published regularly. Collaborate in the Community or strengthen your resume with MHAstry AI.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/ai"
                    className="rounded-full bg-[#275DF5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1E4AD4]"
                  >
                    Prepare with MHAstry AI
                  </Link>
                  <Link
                    href="/community"
                    className="rounded-full border border-[#E7E7F1] bg-[#F7F8FA] px-5 py-2.5 text-sm font-bold text-[#121224] hover:border-[#275DF5]"
                  >
                    Enter Community
                  </Link>
                </div>
              </div>
            ) : (
              jobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.slug || job.id}`}
                  className="naukri-card group flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] text-base font-extrabold text-[#275DF5]">
                      {(job.company_name || "M")[0]?.toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-extrabold text-[#121224] group-hover:text-[#275DF5]">
                        {job.title}
                      </h3>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[#474D6A]">
                        <span>{job.company_name}</span>
                        {job.company_verified && <BadgeCheck className="h-3.5 w-3.5 text-[#275DF5]" />}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#474D6A]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#717B9E]" />
                          {job.city || job.country} · {job.work_mode}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <BriefcaseBusiness className="h-3.5 w-3.5 text-[#717B9E]" />
                          {job.employment_type.replace("_", " ")}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <div className="flex flex-wrap gap-1.5">
                      {job.required_skills.slice(0, 3).map((s) => (
                        <span key={s} className="rounded-full bg-[#F7F8FA] px-2.5 py-1 text-[11px] font-medium text-[#474D6A]">
                          {s}
                        </span>
                      ))}
                    </div>
                    <span className="text-xs font-bold text-[#275DF5]">View &amp; Apply →</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>

        {/* Workflow & Governance */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E7E7F1] bg-white p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-[#275DF5]">Platform Workflow</p>
            <h2 className="mt-1 text-xl font-extrabold text-[#121224]">From preparation to placement</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {JOURNEY_STAGES.map((stage) => (
                <div key={stage.step} className="rounded-2xl border border-[#E7E7F1] bg-[#F7F8FA] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-[#D4A017]">{stage.step}</span>
                    <span className="text-[10px] font-extrabold tracking-wider text-[#121224]">{stage.label}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#474D6A]">{stage.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-[#E7E7F1] bg-white p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-[#275DF5]">Governance &amp; Standards</p>
            <h2 className="mt-1 text-xl font-extrabold text-[#121224]">Built for integrity and trust</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {TRUST_STANDARDS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-2xl border border-[#E7E7F1] bg-[#F7F8FA] p-4">
                    <Icon className="h-4 w-4 text-[#275DF5]" />
                    <h3 className="mt-2 text-xs font-extrabold text-[#121224]">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#474D6A]">{item.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Employer CTA */}
        <section className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-[#E7E7F1] bg-gradient-to-r from-[#121224] via-[#1B2B5C] to-[#275DF5] p-7 text-white sm:flex-row sm:items-center sm:p-9">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#F6D67B]">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold">Partner with MHAstry for verified talent acquisition</h2>
              <p className="mt-1 max-w-xl text-sm text-blue-100">
                Publish verified requisitions, collect structured applications, and accelerate shortlisting
                with transparent ATS alignment in one unified workspace.
              </p>
            </div>
          </div>
          <Link
            href="/signup"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#121224] transition hover:bg-[#FDF6E3]"
          >
            Get Started <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}
