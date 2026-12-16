"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AuditEntry {
  id: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  detail: Record<string, unknown>;
  created_at: string;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<AuditEntry[]>("/admin/audit-logs")
      .then(setLogs)
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="admin"
      title="Security & Governance Audit Logs"
      subtitle="Immutable trail of privileged admin approvals, moderation actions, and consent changes."
    >
      {loading ? (
        <LoadingBlock label="Loading audit trail..." />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--mastry-border)] text-[var(--mastry-muted)]">
                  <th className="py-2">Timestamp</th>
                  <th className="py-2">Action</th>
                  <th className="py-2">Resource</th>
                  <th className="py-2">Actor ID</th>
                  <th className="py-2">Detail</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-[var(--mastry-border)]">
                    <td className="py-2 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="py-2 font-semibold text-[#075BCC]">{l.action}</td>
                    <td className="py-2">
                      {l.resource_type} {l.resource_id ? `(${l.resource_id.slice(0, 8)}…)` : ""}
                    </td>
                    <td className="py-2 font-mono">{l.actor_user_id ? l.actor_user_id.slice(0, 8) : "system"}</td>
                    <td className="py-2 text-[var(--mastry-muted)]">{JSON.stringify(l.detail)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </WorkspaceShell>
  );
}
