"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunityDetail {
  id: string;
  name: string;
  members: Array<{ user_id: string; role_name: string; full_name: string }>;
}

export default function CommunityMembersPage() {
  const { communityId } = useParams<{ communityId: string }>();
  const [comm, setComm] = useState<CommunityDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!communityId) return;
    apiFetch<CommunityDetail>(`/communities/${communityId}`)
      .then(setComm)
      .catch(() => setComm(null))
      .finally(() => setLoading(false));
  }, [communityId]);

  return (
    <WorkspaceShell
      area="student"
      title={comm ? `${comm.name} — Members` : "Community Members"}
      subtitle="Owners, moderators, and active peers in this community."
    >
      <div className="mb-4">
        <Link href={`/community/${communityId}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Server
        </Link>
      </div>
      {loading ? (
        <LoadingBlock label="Loading member directory..." />
      ) : !comm ? null : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {comm.members.map((m) => (
            <Card key={m.user_id} className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold">{m.full_name}</p>
                <p className="text-xs text-[var(--mastry-muted)]">Member ID: {m.user_id.slice(0, 8)}…</p>
              </div>
              <StatusBadge status={m.role_name} />
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
