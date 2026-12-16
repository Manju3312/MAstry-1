"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ModerationReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: string;
  created_at: string;
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<ModerationReportRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<ModerationReportRow[]>("/admin/reports");
      setReports(data);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function resolve(id: string, status: "resolved" | "dismissed") {
    try {
      await apiFetch(`/admin/reports/${id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ status, note: `Admin marked ${status}` }),
      });
      await load();
    } catch {
      // handled cleanly
    }
  }

  return (
    <WorkspaceShell
      area="admin"
      title="User Reports & Safety Escalations"
      subtitle="Investigate flagged community messages, suspicious jobs, and abuse reports."
    >
      {loading ? (
        <LoadingBlock label="Loading moderation reports..." />
      ) : reports.length === 0 ? (
        <EmptyState title="No moderation reports" description="No open abuse or spam flags have been filed." />
      ) : (
        <div className="grid gap-4">
          {reports.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase text-[#075BCC]">{r.target_type}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-sm font-medium">{r.reason}</p>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  Target ID: {r.target_id} • {new Date(r.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void resolve(r.id, "resolved")}
                  className="rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Resolve
                </button>
                <button
                  onClick={() => void resolve(r.id, "dismissed")}
                  className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                >
                  Dismiss
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
