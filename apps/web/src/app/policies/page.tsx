import Link from "next/link";
import { ShieldCheck, FileText, Bot, Cookie, Users, AlertCircle, ArrowRight } from "lucide-react";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";

const POLICY_CARDS = [
  {
    href: "/privacy",
    title: "Privacy Policy",
    badge: "DPDP Act 2023 & GDPR-Aligned",
    icon: ShieldCheck,
    summary:
      "What personal data MHAstry collects, how resumes and profiles stay private, third-party processors (Supabase, Groq, Cohere, Gemini, email), retention, and your rights to access, export, or delete your account.",
  },
  {
    href: "/terms",
    title: "Terms of Service",
    badge: "Everyone Using MHAstry",
    icon: FileText,
    summary:
      "Rules governing Students, Recruiters, verified organizations, and Visitors — including zero-fee job posting standards, organization verification, acceptable use, IP rights, and liability limits.",
  },
  {
    href: "/ai-policy",
    title: "AI Transparency & Safety Policy",
    badge: "Unified MHAstry AI",
    icon: Bot,
    summary:
      "How MHAstry AI processes prompts and documents, strict anti-fabrication rules for resumes, mandatory human review before application submission, exam integrity rules, and AI memory controls.",
  },
  {
    href: "/cookies",
    title: "Cookies & Browser Storage Policy",
    badge: "Zero Ad Tracking",
    icon: Cookie,
    summary:
      "Exact strictly necessary cookies and local storage keys MHAstry uses to keep you signed in securely — no third-party advertising cookies or cross-site trackers.",
  },
  {
    href: "/community-guidelines",
    title: "Community Guidelines",
    badge: "Safe Collaboration",
    icon: Users,
    summary:
      "Standards for moderated community channels, peer discussions, and events: no scams, harassment, fraudulent job links, leaked exam papers, or unauthorized sharing of private resumes.",
  },
  {
    href: "/grievance",
    title: "Grievance Redressal & Data Requests",
    badge: "Rights & Support",
    icon: AlertCircle,
    summary:
      "Submit privacy complaints, fake job reports, security disclosures, or DPDP data access, correction, export, and deletion requests directly inside MHAstry.",
  },
];

export default function PoliciesHubPage() {
  return (
    <LegalLayout
      title="Legal & Policies Center"
      subtitle="Clear, transparent policies covering everyone who visits or uses MHAstry — Students, Minors & Guardians, Recruiters, Employers, Community Members, and AI Users."
    >
      <LegalSection id="overview" title="All Platform Policies">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {POLICY_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group flex flex-col justify-between rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-5 transition hover:border-[#075BCC] hover:bg-white hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#075BCC]/10 text-[#075BCC]">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#495A7A] border border-[#DCE6F5]">
                      {card.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#061A48] group-hover:text-[#075BCC]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#495A7A]">{card.summary}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#075BCC]">
                  Read policy <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </LegalSection>

      <LegalSection id="who-this-covers" title="Who These Policies Apply To">
        <div className="overflow-x-auto rounded-2xl border border-[#DCE6F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFE] text-[#061A48]">
              <tr>
                <th className="px-4 py-3 font-bold">User Group</th>
                <th className="px-4 py-3 font-bold">Key Protections &amp; Responsibilities</th>
                <th className="px-4 py-3 font-bold">Primary Policies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2FA] text-[#334155]">
              <tr>
                <td className="px-4 py-3 font-semibold text-[#061A48]">Visitors &amp; Browsers</td>
                <td className="px-4 py-3">Browse verified public roles and opportunities with zero ad-tracking cookies.</td>
                <td className="px-4 py-3">Privacy, Terms, Cookies</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#061A48]">Students &amp; Job Seekers</td>
                <td className="px-4 py-3">Private resumes, explicit approval before AI-assisted applications, DPDP export &amp; deletion rights.</td>
                <td className="px-4 py-3">Privacy, AI Policy, Terms</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#061A48]">Minors (Under 18) &amp; Guardians</td>
                <td className="px-4 py-3">Parental consent recorded (`parental_consent`), no behavioral profiling or targeted ads.</td>
                <td className="px-4 py-3">Privacy, Grievance</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#061A48]">Recruiters &amp; Employers</td>
                <td className="px-4 py-3">Official company email &amp; admin org verification required; no upfront fees, spam, or off-purpose candidate data reuse.</td>
                <td className="px-4 py-3">Terms, Privacy, AI Policy</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#061A48]">Community Members</td>
                <td className="px-4 py-3">Safe, constructive discussions; no scams, leaked exams, harassment, or personal data leaks.</td>
                <td className="px-4 py-3">Community Guidelines, Terms</td>
              </tr>
            </tbody>
          </table>
        </div>
      </LegalSection>
    </LegalLayout>
  );
}
