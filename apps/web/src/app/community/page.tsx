"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Compass, Hash, MessageSquare, Plus, Users } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunitySummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  visibility: string;
  members_count: number;
  is_member: boolean;
  channels: Array<{ id: string; name: string; slug: string; channel_type: string }>;
}

export default function CommunityHomePage() {
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<CommunitySummary[]>("/communities");
      setCommunities(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load communities.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function join(id: string) {
    try {
      await apiFetch(`/communities/${id}/join`, { method: "POST" });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to join community.");
    }
  }

  const joined = communities.filter((c) => c.is_member);

  return (
    <WorkspaceShell
      area="student"
      title="MAstry Community"
      subtitle="Join college servers, technical peer groups, study channels, and career cohorts."
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Link
            href="/community/explore"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-bold hover:border-[#0056C8]"
          >
            <Compass size={14} className="text-[#0056C8]" /> Explore Communities
          </Link>
          <Link
            href="/messages"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-2 text-xs font-bold hover:border-[#0056C8]"
          >
            <MessageSquare size={14} className="text-[#0056C8]" /> Direct Messages
          </Link>
        </div>
        <Link
          href="/community/create"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#031B4E]"
        >
          <Plus size={14} /> Create Community
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading your communities..." />
      ) : communities.length === 0 ? (
        <EmptyState
          title="No communities available yet"
          description="Create the first community server for your campus or technical cohort."
          action={
            <Link href="/community/create" className="rounded-xl bg-[#0056C8] px-4 py-2 text-sm font-bold text-white">
              Create Community
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {joined.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--mastry-muted)]">
                My Communities ({joined.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {joined.map((c) => (
                  <Card key={c.id} className="flex flex-col justify-between gap-4 transition hover:border-[#0056C8]">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFF8FF] px-2.5 py-1 text-[11px] font-bold text-[#0056C8]">
                          <Users size={12} /> {c.category}
                        </span>
                        <StatusBadge status={c.visibility} />
                      </div>
                      <h3 className="mt-3 text-base font-extrabold">{c.name}</h3>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--mastry-muted)]">
                        {c.description || "Student peer server and placement prep hub"}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {c.channels.slice(0, 3).map((ch) => (
                          <span
                            key={ch.id}
                            className="inline-flex items-center gap-0.5 rounded-md bg-[var(--mastry-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--mastry-muted)]"
                          >
                            <Hash size={10} /> {ch.slug}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-[var(--mastry-border)] pt-3">
                      <span className="tabular-nums text-xs font-semibold text-[var(--mastry-muted)]">
                        {c.members_count} members
                      </span>
                      <Link
                        href={`/community/${c.id}`}
                        className="rounded-xl bg-[#0056C8] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                      >
                        Open Channels
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--mastry-muted)]">
              All Accessible Communities
            </h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {communities.map((c) => (
                <Card key={c.id} className="flex flex-col justify-between gap-4 transition hover:border-[#0056C8]">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-[#EFF8FF] px-2.5 py-1 text-[11px] font-bold text-[#0056C8]">
                        {c.category}
                      </span>
                      <StatusBadge status={c.visibility} />
                    </div>
                    <h3 className="mt-3 text-base font-extrabold">{c.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--mastry-muted)]">
                      {c.description || "Verified peer learning community"}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--mastry-border)] pt-3">
                    <span className="tabular-nums text-xs text-[var(--mastry-muted)]">{c.members_count} members</span>
                    {c.is_member ? (
                      <Link
                        href={`/community/${c.id}`}
                        className="rounded-xl border border-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-[#0056C8] hover:bg-[#EFF8FF]"
                      >
                        Enter
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void join(c.id)}
                        className="rounded-xl bg-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                      >
                        Join Server
                      </button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
