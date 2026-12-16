import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--mastry-border)] bg-[var(--mastry-card)]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <BrandLogo />
          <p className="mt-3 max-w-sm text-sm text-[var(--mastry-muted)]">
            AI-powered Career, Recruitment and Student Community Ecosystem built for India&apos;s students, graduates, employers, and campuses.
          </p>
        </div>
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--mastry-navy)] dark:text-white">Platform</h4>
          <ul className="mt-3 space-y-2 text-sm text-[var(--mastry-muted)]">
            <li><Link href="/jobs" className="hover:text-[#075BCC]">Verified Jobs</Link></li>
            <li><Link href="/opportunities" className="hover:text-[#075BCC]">Opportunities</Link></li>
            <li><Link href="/ai-career-agent" className="hover:text-[#075BCC]">AI Career Agent</Link></li>
            <li><Link href="/communities" className="hover:text-[#075BCC]">Communities</Link></li>
            <li><Link href="/pricing" className="hover:text-[#075BCC]">Pricing</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--mastry-navy)] dark:text-white">Ecosystem</h4>
          <ul className="mt-3 space-y-2 text-sm text-[var(--mastry-muted)]">
            <li><Link href="/for-employers" className="hover:text-[#075BCC]">For Employers</Link></li>
            <li><Link href="/for-colleges" className="hover:text-[#075BCC]">For Colleges</Link></li>
            <li><Link href="/about" className="hover:text-[#075BCC]">About</Link></li>
            <li><Link href="/how-it-works" className="hover:text-[#075BCC]">How It Works</Link></li>
            <li><Link href="/blog" className="hover:text-[#075BCC]">Blog &amp; Resources</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--mastry-navy)] dark:text-white">Trust &amp; Legal</h4>
          <ul className="mt-3 space-y-2 text-sm text-[var(--mastry-muted)]">
            <li><Link href="/privacy" className="hover:text-[#075BCC]">Privacy (DPDP)</Link></li>
            <li><Link href="/terms" className="hover:text-[#075BCC]">Terms of Service</Link></li>
            <li><Link href="/cookie-policy" className="hover:text-[#075BCC]">Cookie Policy</Link></li>
            <li><Link href="/community-guidelines" className="hover:text-[#075BCC]">Community Guidelines</Link></li>
            <li><Link href="/help" className="hover:text-[#075BCC]">Help &amp; Contact</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[var(--mastry-border)] px-4 py-5 text-center text-xs text-[var(--mastry-muted)]">
        © {new Date().getFullYear()} MAstry™. LEARN • SKILL • APPLY • GET HIRED. Demonstration records are clearly labelled.
      </div>
    </footer>
  );
}
