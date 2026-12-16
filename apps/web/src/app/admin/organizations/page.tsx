"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminOrg {
  id: string;
  kind: string;
  name: string;
  legal_name: string;
  official_email: string;
  website: string | null;
  verification_status: string;
}

export default function AdminOrganizationsPage() {
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<AdminOrg[]>("/admin/organizations");
      setOrgs(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load organizations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, decision: "approve" | "reject") {
    await apiFetch(`/admin/organizations/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision, note: `Admin ${decision} via governance portal` }),
    });
    await load();
  }

  return (
    <WorkspaceShell
      area="admin"
      title="Organizations & Verification"
      subtitle="Verify employers and academic institutions before granting publishing rights."
    >
      {error && <div className="mb-4 rounded-xl bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{error}</div>}
      {loading ? (
        <LoadingBlock label="Loading organizations..." />
      ) : (
        <div className="grid gap-4">
          {orgs.map((o) => (
            <Card key={o.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold">{o.name}</h3>
                  <StatusBadge status={o.verification_status} />
                  <span className="rounded bg-[var(--mastry-bg)] px-2 py-0.5 text-xs capitalize text-[var(--mastry-muted)]">
                    {o.kind}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  Legal: {o.legal_name} • {o.official_email} {o.website ? `• ${o.website}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void decide(o.id, "approve")}
                  className="rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Approve
                </button>
                <button
                  onClick={() => void decide(o.id, "reject")}
                  className="rounded-xl border border-[#D34E5B]/40 px-3 py-1.5 text-xs font-semibold text-[#D34E5B]"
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
