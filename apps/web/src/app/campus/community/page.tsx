"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunityRow {
  id: string;
  name: string;
  description: string | null;
  category: string;
  visibility: string;
  members_count: number;
}

export default function CampusCommunityPage() {
  const [communities, setCommunities] = useState<CommunityRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<CommunityRow[]>("/communities")
      .then(setCommunities)
      .catch(() => setCommunities([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="campus"
      title="Private College Communities"
      subtitle="Collaborate with students and alumni inside campus peer channels."
    >
      <div className="mb-4 flex justify-end">
        <Link href="/community/create" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
          + Create College Community
        </Link>
      </div>
      {loading ? (
        <LoadingBlock label="Loading campus communities..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {communities.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#075BCC]">{c.category}</span>
                  <StatusBadge status={c.visibility} />
                </div>
                <h3 className="mt-1 text-base font-bold">{c.name}</h3>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">{c.description}</p>
              </div>
              <Link href={`/community/${c.id}`} className="text-xs font-semibold text-[#075BCC] underline">
                Open Server ({c.members_count} members) →
              </Link>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
