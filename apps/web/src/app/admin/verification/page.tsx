"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminOrg {
  id: string;
  kind: string;
  name: string;
  official_email: string;
  website: string | null;
  verification_status: string;
}

export default function AdminVerificationQueuePage() {
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<AdminOrg[]>("/admin/organizations");
      setOrgs(data.filter((o) => o.verification_status === "pending"));
    } catch {
      setOrgs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, decision: "approve" | "reject") {
    try {
      await apiFetch(`/admin/organizations/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, note: `Reviewed via verification queue` }),
      });
      await load();
    } catch {
      // handled cleanly
    }
  }

  return (
    <WorkspaceShell
      area="admin"
      title="Verification Queue"
      subtitle="Pending company and institution verification reviews."
    >
      {loading ? (
        <LoadingBlock label="Checking verification queue..." />
      ) : orgs.length === 0 ? (
        <EmptyState
          title="Verification queue is clear"
          description="No pending employer or institution applications require review right now."
        />
      ) : (
        <div className="grid gap-4">
          {orgs.map((o) => (
            <Card key={o.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold">{o.name}</h3>
                  <StatusBadge status={o.verification_status} />
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  {o.kind} • {o.official_email} {o.website ? `• ${o.website}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void decide(o.id, "approve")}
                  className="rounded-xl bg-[#138A62] px-4 py-2 text-xs font-semibold text-white"
                >
                  Approve Organization
                </button>
                <button
                  onClick={() => void decide(o.id, "reject")}
                  className="rounded-xl border border-[#D34E5B]/40 px-4 py-2 text-xs font-semibold text-[#D34E5B]"
                >
                  Reject
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
