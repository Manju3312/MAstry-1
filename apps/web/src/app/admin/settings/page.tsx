"use client";

import Link from "next/link";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Primitives";
import { NotificationPreferencesPanel } from "@/components/NotificationPreferencesPanel";

export default function AdminSettingsPage() {
  return (
    <WorkspaceShell
      area="admin"
      title="Platform Configuration & Safeguards"
      subtitle="Runtime infrastructure, AI safety policies, and DPDP compliance guardrails."
    >
      <div className="mb-6">
        <NotificationPreferencesPanel />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">AI Career Agent Guardrails</h2>
            <StatusBadge status="active" />
          </div>
          <p className="text-sm text-[var(--mastry-muted)]">
            LangGraph execution requires explicit student approval before any job submission (`request_user_approval` gate). Resume tailoring preserves default resume source facts and rejects fabricated experience.
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Native Zero-Docker Execution</h2>
            <StatusBadge status="verified" />
          </div>
          <p className="text-sm text-[var(--mastry-muted)]">
            Frontend runs natively on Next.js + Vercel; API runs natively on FastAPI + uv + Render; DB targets hosted Supabase PostgreSQL with RLS and pgvector; async queues run on Celery + managed Redis.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-bold">DPDP & Minor Safeguards</h2>
          <p className="text-sm text-[var(--mastry-muted)]">
            All users record versioned terms/privacy consent during registration, and accounts flagging minor status capture guardian email metadata.
          </p>
          <Link href="/privacy" className="text-xs font-semibold text-[#075BCC] underline">
            Inspect Public Privacy Notice →
          </Link>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-bold">Governance Quick Links</h2>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/admin/verification" className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white">
              Org Verifications
            </Link>
            <Link href="/admin/jobs" className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold">
              Job Moderation
            </Link>
            <Link href="/admin/audit-logs" className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold">
              Audit Logs
            </Link>
          </div>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
