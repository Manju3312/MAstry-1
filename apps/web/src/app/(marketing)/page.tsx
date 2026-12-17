import Link from "next/link";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  FileText,
  GraduationCap,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { EcosystemShowcase } from "@/components/EcosystemShowcase";
import { API_BASE } from "@/lib/api";

async function fetchMarketingData() {
  try {
    const [statsRes, jobsRes] = await Promise.all([
      fetch(`${API_BASE}/api/v1/stats/public`, { cache: "no-store" }),
      fetch(`${API_BASE}/api/v1/jobs?limit=6`, { cache: "no-store" }),
    ]);
    const stats = statsRes.ok ? await statsRes.json() : null;
    const jobsData = jobsRes.ok ? await jobsRes.json() : { items: [] };
    return { stats, jobs: jobsData.items || [] };
  } catch {
    return { stats: null, jobs: [] };
  }
}

const WORKFLOW_STEPS = [
  { step: "01", label: "LEARN", detail: "Structured career roadmaps & skill baselines" },
  { step: "02", label: "SKILL", detail: "Mock interviews & ATS keyword coaching" },
  { step: "03", label: "DISCOVER", detail: "Verified company jobs & campus drives" },
  { step: "04", label: "TAILOR", detail: "Fact-preserved JD-specific resumes" },
  { step: "05", label: "APPLY", detail: "Explicit student approval before submission" },
  { step: "06", label: "GET HIRED", detail: "Real-time passport tracking & interviews" },
];

const ECOSYSTEM_MODULES = [
  {
    icon: BriefcaseBusiness,
    title: "Jobs & Opportunities",
    desc: "Internships, full-time roles, hackathons & more",
    href: "/jobs",
  },
  {
    icon: Bot,
    title: "AI Career Agent",
    desc: "Find, tailor, and apply with AI",
    href: "/ai-career-agent",
  },
  {
    icon: FileText,
    title: "Resume Center",
    desc: "Build, analyze and create job-specific resumes",
    href: "/features",
  },
  {
    icon: Users,
    title: "Student Community",
    desc: "Discuss, collaborate and grow together",
    href: "/communities",
  },
  {
    icon: CalendarDays,
    title: "Interview Prep",
    desc: "AI mock interviews with feedback",
    href: "/features",
  },
  {
    icon: Building2,
    title: "Recruiter Portal",
    desc: "Post jobs, manage applicants and hire",
    href: "/for-employers",
  },
];

export default async function HomePage() {
  const { stats, jobs } = await fetchMarketingData();

  return (
    <div>
      {/* Hero + Full Visual Ecosystem Showcase */}
      <section className="relative overflow-hidden border-b border-[var(--mastry-border)] bg-[radial-gradient(ellipse_at_top_right,_rgba(2,151,237,0.12),_transparent_62%)] py-10 sm:py-14">
        <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0056C8]/20 bg-[#EBF2FF] px-3 py-1 text-xs font-bold text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]">
                <Sparkles size={13} /> LEARN • SKILL • APPLY • GET HIRED
              </span>
              <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[#031B4E] dark:text-white sm:text-[42px] sm:leading-[1.1]">
                AI-Powered Career Ecosystem for Students
              </h1>
              <p className="mt-3 text-pretty text-base leading-relaxed text-[var(--mastry-muted)]">
                Discover opportunities, build your skills, connect with peers, and get hired with AI by your side.
              </p>

              <form
                action="/jobs"
                method="GET"
                className="mt-5 flex flex-col gap-2 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 shadow-[var(--mastry-shadow-md)] sm:flex-row"
              >
                <div className="flex flex-1 items-center gap-2 px-3">
                  <Search size={16} className="shrink-0 text-[#0056C8]" />
                  <input
                    name="q"
                    aria-label="Search jobs by role or skill"
                    placeholder="Role or skill (e.g. AI Engineer)..."
                    className="w-full bg-transparent py-1.5 text-sm outline-none placeholder:text-[var(--mastry-muted)]"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#031B4E]"
                >
                  Search Jobs
                </button>
              </form>

              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0056C8] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#031B4E]"
                >
                  Get Started <ArrowRight size={15} />
                </Link>
                <Link
                  href="/jobs"
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-5 py-2.5 text-sm font-bold transition hover:border-[#0056C8] hover:bg-[#EBF2FF]"
                >
                  Explore Jobs
                </Link>
              </div>
            </div>

            {/* 6-Item Capability Cards on Right/Top */}
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {ECOSYSTEM_MODULES.map((m) => {
                const Icon = m.icon;
                return (
                  <Link
                    key={m.title}
                    href={m.href}
                    className="flex items-start gap-3 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 shadow-[var(--mastry-shadow-sm)] transition hover:border-[#0056C8]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]">
                      <Icon size={18} />
                    </span>
                    <div>
                      <div className="text-sm font-extrabold">{m.title}</div>
                      <p className="mt-0.5 text-xs leading-snug text-[var(--mastry-muted)]">{m.desc}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Interactive Product Frame Showcase matching uploaded design */}
          <EcosystemShowcase stats={stats} jobs={jobs} />
        </div>
      </section>

      {/* Featured Job Opportunities */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0056C8]">Verified Marketplace</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Featured Opportunities</h2>
          </div>
          <Link href="/jobs" className="text-sm font-bold text-[#0056C8] hover:underline">
            View all jobs →
          </Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {jobs.length > 0 ? (
            jobs.slice(0, 4).map((j: any) => (
              <Link
                key={j.id}
                href={`/jobs/${j.slug}`}
                className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5 shadow-[var(--mastry-shadow-sm)] transition hover:border-[#0056C8]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold">{j.title}</h3>
                    <p className="mt-0.5 text-xs text-[var(--mastry-muted)]">
                      {j.company_name} · {j.city || j.country} · {j.work_mode}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62]">
                    <ShieldCheck size={12} /> Verified
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(j.required_skills || []).slice(0, 4).map((sk: string) => (
                    <span
                      key={sk}
                      className="rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </Link>
            ))
          ) : (
            <div className="col-span-2 rounded-2xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-card)] p-8 text-center text-sm text-[var(--mastry-muted)]">
              No verified jobs published yet. Verified employers can publish roles directly from the{" "}
              <Link href="/for-employers" className="font-semibold text-[#0056C8] underline">
                Recruiter Portal
              </Link>
              .
            </div>
          )}
        </div>
      </section>

      {/* 6-Stage Career Pipeline */}
      <section className="border-y border-[var(--mastry-border)] bg-[var(--mastry-card)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0056C8]">How MAstry Works</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">End-to-End Career Execution</h2>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {WORKFLOW_STEPS.map((w) => (
              <div key={w.step} className="rounded-2xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-4 dark:bg-[#0B1730]">
                <div className="tabular-nums text-[11px] font-extrabold text-[#0056C8]">{w.step}</div>
                <div className="mt-1 text-sm font-extrabold tracking-wide">{w.label}</div>
                <p className="mt-1 text-pretty text-xs text-[var(--mastry-muted)]">{w.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Role Ecosystems */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-14 sm:px-6 lg:grid-cols-3">
        {[
          { icon: TrendingUp, title: "Students & Fresh Graduates", desc: "Sign up with any email or OAuth, build your skill roadmap, practice mock interviews, and track every application.", cta: "Create Student Account", href: "/signup" },
          { icon: BriefcaseBusiness, title: "Employers & Recruiters", desc: "Use your corporate domain email to verify your company, publish jobs, screen applicants, and schedule interviews.", cta: "Start Hiring", href: "/for-employers" },
          { icon: GraduationCap, title: "Colleges & Placement Cells", desc: "Sign up with your institutional domain to coordinate campus drives, verify student consent, and track placement metrics.", cta: "Explore Campus Portal", href: "/for-colleges" },
        ].map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.title}
              className="flex flex-col justify-between rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 shadow-[var(--mastry-shadow-sm)]"
            >
              <div>
                <span className="inline-flex rounded-xl bg-[#EBF2FF] p-2.5 text-[#0056C8] dark:bg-[#132852] dark:text-[#7AD9FF]">
                  <Icon size={22} />
                </span>
                <h3 className="mt-3 text-lg font-extrabold">{p.title}</h3>
                <p className="mt-2 text-pretty text-sm text-[var(--mastry-muted)]">{p.desc}</p>
              </div>
              <Link href={p.href} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#0056C8] hover:underline">
                {p.cta} <ArrowRight size={14} />
              </Link>
            </div>
          );
        })}
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-r from-[#031B4E] via-[#0056C8] to-[#0297ED] p-8 text-white shadow-[var(--mastry-shadow-md)] sm:p-12">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">Ready to accelerate your career with MAstry™?</h2>
              <p className="mt-2 max-w-xl text-pretty text-sm text-[#EBF2FF]">
                Start free with verified jobs, master-resume tailoring, and transparent application tracking.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#031B4E] transition hover:bg-[#EBF2FF]"
              >
                Get Started Free
              </Link>
              <Link
                href="/faq"
                className="rounded-xl border border-white/40 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Read FAQs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
