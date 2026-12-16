import Link from "next/link";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  ClipboardCheck,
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

export default async function HomePage() {
  const { stats, jobs } = await fetchMarketingData();

  return (
    <div>
      {/* 1. Hero + Job Search + AI Career Agent Preview */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#EFF8FF] via-[#F7F9FC] to-[var(--mastry-bg)] py-16 dark:from-[#071B4B] dark:to-[#081229]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF2FF] px-3 py-1 text-xs font-bold text-[#075BCC]">
              <Sparkles size={13} /> LEARN • SKILL • APPLY • GET HIRED
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[#071B4B] dark:text-white sm:text-5xl">
              Your Career Journey Starts With MAstry.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-[var(--mastry-muted)]">
              Discover opportunities, build your skills, connect with ambitious students and accelerate your career with AI.
            </p>

            {/* Quick Job Search */}
            <form action="/jobs" method="GET" className="mt-6 flex flex-col gap-2 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 shadow-sm sm:flex-row">
              <div className="flex flex-1 items-center gap-2 px-3">
                <Search size={18} className="text-[#075BCC]" />
                <input name="q" placeholder="Search role, skill (e.g. AI, Python, React)..." className="w-full bg-transparent py-2 text-sm outline-none" />
              </div>
              <input name="city" placeholder="Location (e.g. Hyderabad)" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm outline-none sm:w-44" />
              <button type="submit" className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#071B4B]">
                Search Jobs
              </button>
            </form>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-xl bg-[#075BCC] px-5 py-3 text-sm font-bold text-white hover:bg-[#071B4B]">
                Get Started <ArrowRight size={16} />
              </Link>
              <Link href="/jobs" className="inline-flex items-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-5 py-3 text-sm font-bold hover:border-[#075BCC]">
                Explore Jobs
              </Link>
              <Link href="/dashboard/ai-agent" className="inline-flex items-center gap-2 rounded-xl bg-[#EFF8FF] px-5 py-3 text-sm font-bold text-[#075BCC] hover:bg-[#DFF2FF]">
                <Bot size={16} /> Launch AI Career Agent
              </Link>
            </div>
          </div>

          {/* AI Career Agent Product Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#075BCC]/20 bg-[var(--mastry-card)] p-6 shadow-lg">
              <div className="flex items-center justify-between border-b border-[var(--mastry-border)] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#075BCC] text-white"><Bot size={18} /></span>
                  <div>
                    <div className="text-sm font-bold">MAstry AI Career Agent</div>
                    <div className="text-xs text-[var(--mastry-muted)]">LangGraph Controlled Workflow</div>
                  </div>
                </div>
                <span className="rounded-full bg-[#138A62]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#138A62]">Human Approval</span>
              </div>
              <div className="mt-4 rounded-xl bg-[#EFF8FF] p-3 text-xs font-medium text-[#071B4B]">
                &ldquo;Find five AI Engineer internships in Hyderabad, check my eligibility, tailor my default resume and prepare applications.&rdquo;
              </div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {[
                  "Parses your uploaded default resume & extracts verified facts",
                  "Filters verified company jobs & checks eligibility rules",
                  "Builds job-specific tailored resumes per JD",
                  "Requests your explicit approval before any submission",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2 text-xs text-[var(--mastry-muted)]">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#138A62]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Live Stats from Backend */}
        <div className="mx-auto mt-12 grid max-w-7xl grid-cols-2 gap-4 px-4 sm:grid-cols-4 sm:px-6">
          {[
            { label: "Verified Published Jobs", value: stats ? stats.verified_jobs : "Seeded on API" },
            { label: "Verified Employers", value: stats ? stats.verified_employers : "Admin Moderated" },
            { label: "Active Opportunities", value: stats ? stats.opportunities : "Hackathons & Drives" },
            { label: "Registered Students", value: stats ? stats.students : "India Ecosystem" },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4">
              <div className="text-2xl font-extrabold text-[#075BCC]">{s.value}</div>
              <div className="text-xs font-medium text-[var(--mastry-muted)]">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Job Opportunities */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#075BCC]">Verified Marketplace</span>
            <h2 className="mt-1 text-2xl font-extrabold">Featured Opportunities</h2>
          </div>
          <Link href="/jobs" className="text-sm font-semibold text-[#075BCC] hover:underline">View all jobs →</Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {jobs.length > 0 ? jobs.map((j: any) => (
            <Link key={j.id} href={`/jobs/${j.slug}`} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5 transition hover:border-[#075BCC]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold">{j.title}</h3>
                  <p className="text-xs text-[var(--mastry-muted)]">{j.company_name} · {j.city || j.country} · {j.work_mode}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#138A62]">
                  <ShieldCheck size={12} /> Verified
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(j.required_skills || []).slice(0, 4).map((sk: string) => (
                  <span key={sk} className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#075BCC]">{sk}</span>
                ))}
              </div>
            </Link>
          )) : (
            <div className="col-span-2 rounded-2xl border border-dashed border-[var(--mastry-border)] p-8 text-center text-sm text-[var(--mastry-muted)]">
              Start the FastAPI backend to load live verified job listings.
            </div>
          )}
        </div>
      </section>

      {/* How MAstry Works + Pillars */}
      <section className="border-y border-[var(--mastry-border)] bg-[var(--mastry-card)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-[#075BCC]">How MAstry Works</span>
            <h2 className="mt-1 text-2xl font-extrabold">LEARN → SKILL → DISCOVER → TAILOR → APPLY → GET HIRED</h2>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: FileText, title: "Resume Intelligence", text: "Upload your default resume once. Generate truthful, JD-tailored versions with ATS scores.", href: "/features" },
              { icon: Bot, title: "AI Career Agent", text: "13 allowlisted LangGraph tools match jobs, tailor resumes, and await your approval.", href: "/ai-career-agent" },
              { icon: Users, title: "Student Communities", text: "Topic channels, study groups, events, and peer messaging with moderation.", href: "/communities" },
              { icon: Building2, title: "Recruiters & Campuses", text: "Verified employers and TPO placement cells manage drives with strict privacy.", href: "/for-employers" },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Link key={card.title} href={card.href} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-5 transition hover:border-[#075BCC]">
                  <span className="inline-flex rounded-xl bg-[#DFF2FF] p-2.5 text-[#075BCC]"><Icon size={20} /></span>
                  <h3 className="mt-3 font-bold">{card.title}</h3>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">{card.text}</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Career Growth, Employers & Campuses */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-14 sm:px-6 lg:grid-cols-3">
        {[
          { icon: TrendingUp, title: "Students & Fresh Graduates", desc: "Build your skill roadmap, practice mock interviews, and track every application transparently.", cta: "Create Student Account", href: "/signup" },
          { icon: BriefcaseBusiness, title: "Employers & Recruiters", desc: "Get verified, publish jobs, screen ATS-matched applicants, and schedule interviews.", cta: "Start Hiring", href: "/for-employers" },
          { icon: GraduationCap, title: "Colleges & Placement Cells", desc: "Coordinate campus drives, verify student consent, and track placement outcomes.", cta: "Explore Campus Portal", href: "/for-colleges" },
        ].map((p) => {
          const Icon = p.icon;
          return (
            <div key={p.title} className="flex flex-col justify-between rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6">
              <div>
                <Icon size={24} className="text-[#075BCC]" />
                <h3 className="mt-3 text-lg font-bold">{p.title}</h3>
                <p className="mt-2 text-sm text-[var(--mastry-muted)]">{p.desc}</p>
              </div>
              <Link href={p.href} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#075BCC] hover:underline">
                {p.cta} <ArrowRight size={14} />
              </Link>
            </div>
          );
        })}
      </section>

      {/* FAQ & Final CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-r from-[#071B4B] via-[#075BCC] to-[#079BEA] p-8 text-white sm:p-12">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">Ready to accelerate your career with MAstry™?</h2>
              <p className="mt-2 max-w-xl text-sm text-[#DFF2FF]">
                Start free with verified jobs, default-resume tailoring, and transparent application tracking.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#071B4B] hover:bg-[#EFF8FF]">Get Started Free</Link>
              <Link href="/faq" className="rounded-xl border border-white/40 px-5 py-3 text-sm font-bold text-white hover:bg-white/10">Read FAQs</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
