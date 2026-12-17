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
  const isSuccess = ["verified", "published", "approved", "active", "accepted", "selected", "completed"].includes(s);
  const isWarn = ["pending", "pending_review", "awaiting_approval", "under_review", "shortlisted", "interview", "invited", "draft"].includes(s);
  const isDanger = ["rejected", "suspended", "closed", "cancelled", "submission_failed"].includes(s);

  const tone = isSuccess
    ? "bg-[#138A62]/12 text-[#138A62] dark:bg-emerald-500/15 dark:text-emerald-300"
    : isWarn
      ? "bg-[#C47A13]/14 text-[#C47A13] dark:bg-amber-500/15 dark:text-amber-300"
      : isDanger
        ? "bg-[#D34E5B]/12 text-[#D34E5B] dark:bg-rose-500/15 dark:text-rose-300"
        : "bg-[#075BCC]/10 text-[#075BCC] dark:bg-sky-500/15 dark:text-sky-300";

  const dot = isSuccess
    ? "bg-[#138A62] dark:bg-emerald-400"
    : isWarn
      ? "bg-[#C47A13] dark:bg-amber-400"
      : isDanger
        ? "bg-[#D34E5B] dark:bg-rose-400"
        : "bg-[#075BCC] dark:bg-sky-400";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${tone}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {status.replaceAll("_", " ")}
    </span>
  );
}

export function CircularProgress({
  percent,
  size = 52,
  strokeWidth = 5,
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
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[var(--mastry-border)]"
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
  badgeIcon,
  badgeLabel,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  quickActions?: HeroQuickAction[];
  badgeIcon?: ReactNode;
  badgeLabel?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#031B4E] via-[#0056C8] to-[#0297ED] p-6 text-white shadow-[var(--mastry-shadow-md)] sm:p-7">
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-white/10 blur-2xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-16 right-40 h-44 w-44 rounded-full bg-[#7AD9FF]/15 blur-2xl"
        aria-hidden="true"
      />
      <div className="relative grid items-center gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {eyebrow && (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide text-[#DFF2FF] backdrop-blur-sm">
              {eyebrow}
            </div>
          )}
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h2>
          <p className="mt-1.5 max-w-xl text-sm text-[#DFF2FF]">{description}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              href={primaryCta.href}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#031B4E] shadow-sm transition hover:bg-[#EFF8FF]"
            >
              {primaryCta.label} →
            </Link>
            {secondaryCta && (
              <Link
                href={secondaryCta.href}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                {secondaryCta.label}
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 lg:col-span-5 lg:justify-end">
          {badgeIcon && (
            <div className="hidden h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/12 text-white shadow-inner backdrop-blur-md sm:flex">
              {badgeIcon}
              {badgeLabel && (
                <span className="mt-1 text-[10px] font-extrabold tracking-wider text-[#DFF2FF]">
                  {badgeLabel}
                </span>
              )}
            </div>
          )}
          {quickActions.length > 0 && (
            <div className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:min-w-[260px]">
              {quickActions.map((qa) => (
                <Link
                  key={qa.href + qa.label}
                  href={qa.href}
                  className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/95 px-3 py-2.5 text-xs font-bold text-[#0F172A] shadow-sm transition hover:-translate-y-0.5 hover:bg-white"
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
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mastry-light-blue)] text-sm font-extrabold text-[#075BCC]">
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
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#075BCC] border-t-transparent" />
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
