import Link from "next/link";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  FileText,
  GraduationCap,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { API_BASE } from "@/lib/api";

async function fetchMarketingData() {
  try {
    const [statsRes, jobsRes] = await Promise.all([
      fetch(`${API_BASE}/api/v1/stats/public`, { cache: "no-store" }),
      fetch(`${API_BASE}/api/v1/jobs?limit=4`, { cache: "no-store" }),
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

export default async function HomePage() {
  const { stats, jobs } = await fetchMarketingData();

  return (
    <div>
      {/* Hero + Quick Job Search + AI Career Agent Workflow */}
      <section className="relative overflow-hidden border-b border-[var(--mastry-border)] bg-[radial-gradient(ellipse_at_top,_rgba(7,155,234,0.12),_transparent_62%)] py-14 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#075BCC]/20 bg-[var(--mastry-light-blue)] px-3 py-1 text-xs font-bold text-[#075BCC] dark:text-[#7CC4FF]">
              <Sparkles size={13} /> LEARN • SKILL • APPLY • GET HIRED
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[var(--mastry-navy)] dark:text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
              Your Career Journey Starts With MAstry.
            </h1>
            <p className="mt-4 max-w-2xl text-pretty text-base leading-relaxed text-[var(--mastry-muted)] sm:text-lg">
              Discover verified opportunities, tailor your default resume with AI guardrails, connect with ambitious student communities, and accelerate your hiring journey across India.
            </p>

            {/* Quick Job Search */}
            <form
              action="/jobs"
              method="GET"
              className="mt-6 flex flex-col gap-2 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 shadow-[var(--mastry-shadow-md)] sm:flex-row"
            >
              <div className="flex flex-1 items-center gap-2.5 px-3">
                <Search size={18} className="shrink-0 text-[#075BCC]" />
                <input
                  name="q"
                  aria-label="Search jobs by role or skill"
                  placeholder="Role or skill (e.g. AI Engineer, Python, React)..."
                  className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-[var(--mastry-muted)]"
                />
              </div>
              <input
                name="city"
                aria-label="Search location"
                placeholder="City (e.g. Hyderabad)"
                className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm outline-none focus:border-[#075BCC] sm:w-44"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#071B4B] active:scale-[0.98]"
              >
                Search Jobs
              </button>
            </form>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#075BCC] px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors duration-150 hover:bg-[#071B4B] active:scale-[0.98]"
              >
                Get Started <ArrowRight size={16} />
              </Link>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-5 py-3 text-sm font-bold transition-colors duration-150 hover:border-[#075BCC] hover:bg-[var(--mastry-light-blue)]"
              >
                Explore Jobs
              </Link>
              <Link
                href="/dashboard/ai-agent"
                className="inline-flex items-center gap-2 rounded-xl border border-[#075BCC]/20 bg-[var(--mastry-light-blue)] px-5 py-3 text-sm font-bold text-[#075BCC] transition-colors duration-150 hover:bg-[var(--mastry-pale-blue)] dark:text-[#7CC4FF]"
              >
                <Bot size={16} /> Launch AI Career Agent
              </Link>
            </div>
          </div>

          {/* AI Career Agent Product Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#075BCC]/25 bg-[var(--mastry-card)] p-6 shadow-[var(--mastry-shadow-md)]">
              <div className="flex items-center justify-between border-b border-[var(--mastry-border)] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#075BCC] text-white">
                    <Bot size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-bold">MAstry AI Career Agent</div>
                    <div className="text-xs text-[var(--mastry-muted)]">LangGraph State &amp; Tool Checkpoints</div>
                  </div>
                </div>
                <span className="rounded-full bg-[#138A62]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62] dark:text-emerald-300">
                  Approval Gate
                </span>
              </div>
              <div className="mt-4 rounded-xl border border-[#075BCC]/15 bg-[var(--mastry-light-blue)] p-3.5 text-xs font-medium leading-relaxed text-[var(--mastry-navy)] dark:text-[#DFF2FF]">
                &ldquo;Find five AI Engineer internships in Hyderabad, check my eligibility, tailor my default resume and prepare applications.&rdquo;
              </div>
              <ul className="mt-4 space-y-2.5">
                {[
                  "Parses your uploaded master resume & preserves verified facts",
                  "Filters verified company jobs & validates eligibility criteria",
                  "Builds separate job-specific resumes aligned to the JD",
                  "Pauses for your explicit approval before any submission",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-xs text-[var(--mastry-muted)]">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#138A62] dark:text-emerald-400" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Live Platform Metrics from PostgreSQL */}
        <div className="mx-auto mt-12 grid max-w-7xl grid-cols-2 gap-4 px-4 sm:grid-cols-4 sm:px-6">
          {[
            { label: "Verified Published Jobs", value: stats ? stats.verified_jobs : 0, icon: BriefcaseBusiness },
            { label: "Verified Employers", value: stats ? stats.verified_employers : 0, icon: Building2 },
            { label: "Active Opportunities", value: stats ? stats.opportunities : 0, icon: Sparkles },
            { label: "Registered Students", value: stats ? stats.students : 0, icon: Users },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.label}
                className="flex items-center justify-between rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 shadow-[var(--mastry-shadow-sm)]"
              >
                <div>
                  <div className="tabular-nums text-2xl font-extrabold text-[#075BCC] dark:text-[#7CC4FF]">{s.value}</div>
                  <div className="mt-0.5 text-xs font-medium text-[var(--mastry-muted)]">{s.label}</div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--mastry-light-blue)] text-[#075BCC] dark:text-[#7CC4FF]">
                  <Icon size={17} />
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Featured Job Opportunities */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#075BCC]">Verified Marketplace</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Featured Opportunities</h2>
          </div>
          <Link href="/jobs" className="text-sm font-semibold text-[#075BCC] hover:underline">
            View all jobs →
          </Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {jobs.length > 0 ? (
            jobs.map((j: any) => (
              <Link
                key={j.id}
                href={`/jobs/${j.slug}`}
                className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5 shadow-[var(--mastry-shadow-sm)] transition-colors duration-150 hover:border-[#075BCC]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold">{j.title}</h3>
                    <p className="mt-0.5 text-xs text-[var(--mastry-muted)]">
                      {j.company_name} · {j.city || j.country} · {j.work_mode}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#138A62] dark:text-emerald-300">
                    <ShieldCheck size={12} /> Verified
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(j.required_skills || []).slice(0, 4).map((sk: string) => (
                    <span
                      key={sk}
                      className="rounded-full bg-[var(--mastry-light-blue)] px-2.5 py-0.5 text-[11px] font-semibold text-[#075BCC] dark:text-[#7CC4FF]"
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
              <Link href="/for-employers" className="font-semibold text-[#075BCC] underline">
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
            <span className="text-xs font-bold uppercase tracking-wider text-[#075BCC]">How MAstry Works</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">End-to-End Career Execution</h2>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {WORKFLOW_STEPS.map((w) => (
              <div key={w.step} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-4">
                <div className="tabular-nums text-[11px] font-extrabold text-[#075BCC]">{w.step}</div>
                <div className="mt-1 text-sm font-extrabold tracking-wide">{w.label}</div>
                <p className="mt-1 text-pretty text-xs text-[var(--mastry-muted)]">{w.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: FileText, title: "Resume Intelligence", text: "Upload your master resume once. Generate truthful, JD-tailored versions with ATS scoring.", href: "/features" },
              { icon: Bot, title: "AI Career Agent", text: "13 allowlisted LangGraph tools match verified jobs, tailor resumes, and await your approval.", href: "/ai-career-agent" },
              { icon: Users, title: "Student Communities", text: "Topic channels, study groups, live events, and peer messaging with strict privacy.", href: "/communities" },
              { icon: Building2, title: "Recruiters & Campuses", text: "Verified organizations and TPO placement cells manage hiring drives transparently.", href: "/for-employers" },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.title}
                  href={card.href}
                  className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-5 transition-colors duration-150 hover:border-[#075BCC]"
                >
                  <span className="inline-flex rounded-xl bg-[var(--mastry-pale-blue)] p-2.5 text-[#075BCC] dark:text-[#7CC4FF]">
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-3 font-bold">{card.title}</h3>
                  <p className="mt-1 text-pretty text-xs text-[var(--mastry-muted)]">{card.text}</p>
                </Link>
              );
            })}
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
                <span className="inline-flex rounded-xl bg-[var(--mastry-light-blue)] p-2.5 text-[#075BCC] dark:text-[#7CC4FF]">
                  <Icon size={22} />
                </span>
                <h3 className="mt-3 text-lg font-bold">{p.title}</h3>
                <p className="mt-2 text-pretty text-sm text-[var(--mastry-muted)]">{p.desc}</p>
              </div>
              <Link href={p.href} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#075BCC] hover:underline">
                {p.cta} <ArrowRight size={14} />
              </Link>
            </div>
          );
        })}
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-r from-[#071B4B] via-[#075BCC] to-[#079BEA] p-8 text-white shadow-[var(--mastry-shadow-md)] sm:p-12">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">Ready to accelerate your career with MAstry™?</h2>
              <p className="mt-2 max-w-xl text-pretty text-sm text-[#DFF2FF]">
                Start free with verified jobs, master-resume tailoring, and transparent application tracking.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#071B4B] transition-colors duration-150 hover:bg-[#EFF8FF]"
              >
                Get Started Free
              </Link>
              <Link
                href="/faq"
                className="rounded-xl border border-white/40 px-5 py-3 text-sm font-bold text-white transition-colors duration-150 hover:bg-white/10"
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
