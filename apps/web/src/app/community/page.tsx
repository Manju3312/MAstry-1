"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
            className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
          >
            Explore All Communities
          </Link>
          <Link
            href="/messages"
            className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
          >
            Direct Messages
          </Link>
        </div>
        <Link
          href="/community/create"
          className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
        >
          + Create Community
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
          description="Create the first community server for your campus or tech stack."
          action={
            <Link href="/community/create" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white">
              Create Community
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {joined.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">
                Your Joined Servers
              </h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {joined.map((c) => (
                  <Card key={c.id} className="flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#075BCC]">{c.category}</span>
                        <StatusBadge status={c.visibility} />
                      </div>
                      <h3 className="mt-1 text-base font-bold">{c.name}</h3>
                      <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                        {c.description || "Student career community"}
                      </p>
                      <p className="mt-2 text-xs text-[var(--mastry-muted)]">
                        {c.members_count} members • {c.channels.length} channels
                      </p>
                    </div>
                    <Link
                      href={`/community/${c.id}`}
                      className="rounded-xl bg-[#075BCC] px-4 py-2 text-center text-xs font-semibold text-white hover:bg-[#071B4B]"
                    >
                      Open Channels
                    </Link>
                  </Card>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">
              All Accessible Communities
            </h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {communities.map((c) => (
                <Card key={c.id} className="flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#075BCC]">{c.category}</span>
                      <StatusBadge status={c.visibility} />
                    </div>
                    <h3 className="mt-1 text-base font-bold">{c.name}</h3>
                    <p className="mt-1 text-xs text-[var(--mastry-muted)]">{c.description}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--mastry-muted)]">{c.members_count} members</span>
                    {c.is_member ? (
                      <Link
                        href={`/community/${c.id}`}
                        className="rounded-xl border border-[#075BCC] px-3 py-1.5 text-xs font-semibold text-[#075BCC]"
                      >
                        Enter
                      </Link>
                    ) : (
                      <button
                        onClick={() => void join(c.id)}
                        className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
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
