"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminCommunity {
  id: string;
  name: string;
  category: string;
  visibility: string;
  members_count: number;
  created_at: string;
}

export default function AdminCommunitiesPage() {
  const [communities, setCommunities] = useState<AdminCommunity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<AdminCommunity[]>("/admin/communities")
      .then(setCommunities)
      .catch(() => setCommunities([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="admin"
      title="Community Governance"
      subtitle="Inspect all public, private, and college communities across MAstry."
    >
      {loading ? (
        <LoadingBlock label="Loading communities..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {communities.map((c) => (
            <Card key={c.id} className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">{c.name}</h3>
                  <StatusBadge status={c.visibility} />
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  {c.category} • {c.members_count} members
                </p>
              </div>
              <Link href="/admin/reports" className="text-xs font-semibold text-[#075BCC] hover:underline">
                Reports →
              </Link>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
