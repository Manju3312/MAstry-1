import Link from "next/link";
import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5 shadow-[var(--mastry-shadow-sm)] ${className}`}
    >
      {children}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const isSuccess = ["verified", "published", "approved", "active", "accepted", "selected", "completed", "shortlisted"].includes(s);
  const isWarn = ["pending", "pending_review", "awaiting_approval", "under_review", "interview", "invited", "draft"].includes(s);
  const isDanger = ["rejected", "suspended", "closed", "cancelled", "submission_failed"].includes(s);

  const tone = isSuccess
    ? "bg-[#138A62]/12 text-[#138A62] dark:bg-emerald-500/15 dark:text-emerald-300"
    : isWarn
      ? "bg-[#0297ED]/12 text-[#0056C8] dark:bg-sky-500/15 dark:text-sky-300"
      : isDanger
        ? "bg-[#D34E5B]/12 text-[#D34E5B] dark:bg-rose-500/15 dark:text-rose-300"
        : "bg-[#EBF2FF] text-[#0056C8] dark:bg-sky-500/15 dark:text-sky-300";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${tone}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

const BADGE_PRESETS: Record<string, { label: string; style: string }> = {
  email_verified: { label: "Email Verified", style: "bg-[#EBF2FF] text-[#0056C8]" },
  student_verified: { label: "Student Verified", style: "bg-[#138A62]/15 text-[#138A62]" },
  identity_verified: { label: "Identity Verified", style: "bg-[#138A62]/15 text-[#138A62]" },
  verified_company: { label: "Verified Company", style: "bg-[#138A62]/15 text-[#138A62]" },
  verified_recruiter: { label: "Verified Recruiter", style: "bg-[#138A62]/15 text-[#138A62]" },
  company_affiliated: { label: "Company Affiliated", style: "bg-[#EBF2FF] text-[#0056C8]" },
  verified_institution: { label: "Verified Institution", style: "bg-[#138A62]/15 text-[#138A62]" },
  verified_job: { label: "Verified Job", style: "bg-[#138A62]/15 text-[#138A62]" },
  pending_verification: { label: "Pending Verification", style: "bg-[#C47A13]/15 text-[#C47A13]" },
  pending_approval: { label: "Pending Approval", style: "bg-[#C47A13]/15 text-[#C47A13]" },
  pending_review: { label: "Pending Review", style: "bg-[#C47A13]/15 text-[#C47A13]" },
  changes_requested: { label: "Changes Requested", style: "bg-[#C47A13]/15 text-[#C47A13]" },
  needs_resubmission: { label: "Resubmission Needed", style: "bg-[#C47A13]/15 text-[#C47A13]" },
  not_verified: { label: "Not Verified", style: "bg-slate-200/80 text-slate-600" },
  verified: { label: "Verified", style: "bg-[#138A62]/15 text-[#138A62]" },
  approved: { label: "Approved", style: "bg-[#138A62]/15 text-[#138A62]" },
  pending: { label: "Pending Verification", style: "bg-[#C47A13]/15 text-[#C47A13]" },
  unverified: { label: "Not Verified", style: "bg-slate-200/80 text-slate-600" },
  rejected: { label: "Rejected", style: "bg-[#D34E5B]/15 text-[#D34E5B]" },
  expired: { label: "Expired", style: "bg-[#D34E5B]/15 text-[#D34E5B]" },
  suspended: { label: "Suspended", style: "bg-[#D34E5B]/15 text-[#D34E5B]" },
};

export function VerificationBadge({
  variant,
  status,
  label,
}: {
  variant?: keyof typeof BADGE_PRESETS | string;
  status?: keyof typeof BADGE_PRESETS | string;
  label?: string;
}) {
  const key = (variant || status || "not_verified").toLowerCase();
  const preset = BADGE_PRESETS[key] || {
    label: key.replaceAll("_", " "),
    style: "bg-[#EBF2FF] text-[#0056C8]",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${preset.style}`}>
      {label || preset.label}
    </span>
  );
}

export function AlertBanner({
  tone = "info",
  children,
  className = "",
}: {
  tone?: "success" | "error" | "warning" | "info";
  children: ReactNode;
  className?: string;
}) {
  const styles: Record<string, string> = {
    success: "border-[#138A62]/30 bg-[#138A62]/10 text-[#138A62]",
    error: "border-[#D34E5B]/30 bg-[#D34E5B]/10 text-[#D34E5B]",
    warning: "border-[#C47A13]/35 bg-[#C47A13]/10 text-[#C47A13]",
    info: "border-[#0056C8]/25 bg-[#EBF2FF] text-[#031B4E] dark:bg-[#132852] dark:text-[#EBF2FF]",
  };
  return (
    <div className={`rounded-xl border p-3 text-xs font-semibold ${styles[tone]} ${className}`}>
      {children}
    </div>
  );
}

export function FilterTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ value: string; label: string }>;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.value || "__all__"}
          type="button"
          onClick={() => onChange(tab.value)}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize transition ${
            value === tab.value
              ? "bg-[#0056C8] text-white shadow-xs"
              : "border border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)] hover:border-[#0056C8] hover:text-[var(--mastry-text)]"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function CircularProgress({
  percent,
  size = 54,
  strokeWidth = 5.5,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[#E2E8F0] dark:text-[#1E325C]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#138A62"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function MastryBotMascot({ size = 108 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="botBodyGrad" x1="25" y1="20" x2="95" y2="110" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCEBFF" />
        </linearGradient>
        <linearGradient id="botVisorGrad" x1="36" y1="36" x2="84" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#031B4E" />
          <stop offset="1" stopColor="#0B2E7A" />
        </linearGradient>
      </defs>
      {/* Antenna */}
      <line x1="60" y1="10" x2="60" y2="22" stroke="#DCEBFF" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="9" r="5" fill="#7AD9FF" />
      {/* Ears */}
      <rect x="20" y="38" width="9" height="18" rx="4.5" fill="#0056C8" />
      <rect x="91" y="38" width="9" height="18" rx="4.5" fill="#0056C8" />
      {/* Head */}
      <rect x="27" y="21" width="66" height="46" rx="20" fill="url(#botBodyGrad)" />
      {/* Visor */}
      <rect x="35" y="30" width="50" height="28" rx="13" fill="url(#botVisorGrad)" />
      {/* Glowing Eyes */}
      <circle cx="48" cy="44" r="5" fill="#38BDF8" />
      <circle cx="46.8" cy="42.5" r="1.6" fill="#FFFFFF" />
      <circle cx="72" cy="44" r="5" fill="#38BDF8" />
      <circle cx="70.8" cy="42.5" r="1.6" fill="#FFFFFF" />
      {/* Smile */}
      <path d="M54 50.5C56.5 53 63.5 53 66 50.5" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
      {/* Waving left arm */}
      <path d="M29 77C21 73 16 64 19 57" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" />
      <circle cx="19" cy="56" r="5.5" fill="#DCEBFF" />
      {/* Right arm */}
      <path d="M91 77C98 83 101 91 97 96" stroke="#DCEBFF" strokeWidth="9" strokeLinecap="round" />
      {/* Torso */}
      <rect x="34" y="71" width="52" height="39" rx="18" fill="url(#botBodyGrad)" />
      {/* MAstry badge on chest */}
      <rect x="44" y="81" width="32" height="16" rx="6" fill="#EBF2FF" />
      <text
        x="60"
        y="92"
        textAnchor="middle"
        fill="#0056C8"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Inter, sans-serif"
      >
        MAstry
      </text>
    </svg>
  );
}

export interface HeroQuickAction {
  label: string;
  href: string;
  icon: ReactNode;
}

export function RoleHeroBanner({
  eyebrow,
  title,
  description,
  primaryCta,
  secondaryCta,
  quickActions = [],
  showMascot = true,
  badgeIcon,
  badgeLabel,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  quickActions?: HeroQuickAction[];
  showMascot?: boolean;
  badgeIcon?: ReactNode;
  badgeLabel?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#031B4E] via-[#0056C8] to-[#0297ED] p-6 text-white shadow-[var(--mastry-shadow-md)] sm:p-7">
      <div
        className="pointer-events-none absolute -right-14 -top-14 h-64 w-64 rounded-full bg-white/10 blur-2xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-16 right-44 h-48 w-48 rounded-full bg-[#7AD9FF]/20 blur-2xl"
        aria-hidden="true"
      />

      <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-xl">
          {eyebrow && (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide text-[#EBF2FF] backdrop-blur-sm">
              {eyebrow}
            </div>
          )}
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#EBF2FF]">{description}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href={primaryCta.href}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#031B4E] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#021236]"
            >
              {primaryCta.label} →
            </Link>
            {secondaryCta && (
              <Link
                href={secondaryCta.href}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                {secondaryCta.label}
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 lg:justify-end">
          {showMascot ? (
            <div className="hidden shrink-0 drop-shadow-md sm:block">
              <MastryBotMascot size={114} />
            </div>
          ) : (
            badgeIcon && (
              <div className="hidden h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white backdrop-blur-md sm:flex">
                {badgeIcon}
                {badgeLabel && (
                  <span className="mt-1 text-[10px] font-extrabold tracking-wider text-[#EBF2FF]">
                    {badgeLabel}
                  </span>
                )}
              </div>
            )
          )}

          {quickActions.length > 0 && (
            <div className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:grid-cols-1 sm:min-w-[168px]">
              {quickActions.map((qa) => (
                <Link
                  key={qa.href + qa.label}
                  href={qa.href}
                  className="flex items-center gap-2.5 rounded-xl border border-white/30 bg-white/95 px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-sm transition hover:-translate-x-0.5 hover:bg-white"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FF] text-[#0056C8]">
                    {qa.icon}
                  </span>
                  <span className="truncate">{qa.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-card)] px-6 py-12 text-center shadow-[var(--mastry-shadow-sm)]">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mastry-light-blue)] text-sm font-extrabold text-[#0056C8]">
        M
      </div>
      <h3 className="text-base font-bold text-[var(--mastry-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-pretty text-sm text-[var(--mastry-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="space-y-3 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 shadow-[var(--mastry-shadow-sm)]">
      <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--mastry-muted)]">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0056C8] border-t-transparent" />
        {label}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="h-12 animate-pulse rounded-xl bg-[var(--mastry-border)]/55" />
        <div className="h-12 animate-pulse rounded-xl bg-[var(--mastry-border)]/45" />
        <div className="h-12 animate-pulse rounded-xl bg-[var(--mastry-border)]/35" />
      </div>
    </div>
  );
}
