import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5 shadow-xs ${className}`}>
      {children}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const tone =
    ["verified", "published", "approved", "active", "accepted", "selected", "completed"].includes(s)
      ? "bg-[#138A62]/12 text-[#138A62]"
      : ["pending", "pending_review", "awaiting_approval", "under_review", "shortlisted", "interview", "invited", "draft"].includes(s)
      ? "bg-[#C47A13]/14 text-[#C47A13]"
      : ["rejected", "suspended", "closed", "cancelled", "submission_failed"].includes(s)
      ? "bg-[#D34E5B]/12 text-[#D34E5B]"
      : "bg-[#075BCC]/10 text-[#075BCC]";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${tone}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-card)] px-6 py-12 text-center">
      <h3 className="text-base font-bold text-[var(--mastry-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--mastry-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-8 text-sm text-[var(--mastry-muted)]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#075BCC] border-t-transparent" />
      {label}
    </div>
  );
}
