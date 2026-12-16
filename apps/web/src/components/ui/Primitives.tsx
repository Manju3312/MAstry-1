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
