"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, FileText, Scale, Bot, Cookie, Users, AlertCircle, Printer } from "lucide-react";

export const POLICY_LINKS = [
  { href: "/policies", label: "Legal Center", icon: Scale },
  { href: "/privacy", label: "Privacy Policy", icon: ShieldCheck },
  { href: "/terms", label: "Terms of Service", icon: FileText },
  { href: "/ai-policy", label: "AI Policy", icon: Bot },
  { href: "/cookies", label: "Cookies & Storage", icon: Cookie },
  { href: "/community-guidelines", label: "Community Guidelines", icon: Users },
  { href: "/grievance", label: "Grievance & Requests", icon: AlertCircle },
] as const;

export const POLICY_EFFECTIVE_DATE = "December 23, 2026";
export const POLICY_VERSION = "2026.1";

interface LegalLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function LegalLayout({ title, subtitle, children }: LegalLayoutProps) {
  const pathname = usePathname();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header Banner */}
      <div className="rounded-3xl border border-[#DCE6F5] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#075BCC]">
              MHAstry Legal &amp; Trust Center
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#061A48] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#495A7A]">{subtitle}</p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end print:hidden">
            <span className="inline-flex items-center rounded-full border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1 text-[11px] font-semibold text-[#061A48]">
              Version {POLICY_VERSION} · Updated {POLICY_EFFECTIVE_DATE}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F5] bg-white px-3 py-1.5 text-xs font-semibold text-[#495A7A] hover:border-[#075BCC] hover:text-[#075BCC]"
            >
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </button>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav
          aria-label="Legal & Policies Navigation"
          className="mt-6 flex flex-wrap gap-2 border-t border-[#EDF2FA] pt-5 print:hidden"
        >
          {POLICY_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#061A48] text-white shadow-sm"
                    : "border border-[#DCE6F5] bg-[#F8FAFE] text-[#495A7A] hover:border-[#075BCC] hover:text-[#075BCC]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <div className="mt-6 rounded-3xl border border-[#DCE6F5] bg-white p-6 sm:p-10 shadow-sm space-y-8 text-sm leading-relaxed text-[#334155]">
        {children}

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
          <p className="font-bold">Important Legal Notice</p>
          <p className="mt-1">
            These policies accurately describe how the MHAstry platform currently operates (including
            authentication, private storage, DPDP rights, community moderation, and AI workflows).
            Before commercial public launch, the platform operator should insert the registered
            company legal name, physical office address, and designated Grievance Officer contact
            details, and have these documents reviewed by qualified legal counsel for applicable
            jurisdictions.
          </p>
        </div>
      </div>
    </div>
  );
}

export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3 border-b border-[#EDF2FA] pb-6 last:border-b-0 last:pb-0">
      <h2 className="text-lg font-extrabold text-[#061A48]">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-[#334155]">{children}</div>
    </section>
  );
}
