"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunitySummary {
  id: string;
  name: string;
  description: string | null;
  category: string;
  visibility: string;
  members_count: number;
  is_member: boolean;
}

export default function ExploreCommunitiesPage() {
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<CommunitySummary[]>("/communities");
      setCommunities(data);
    } catch {
      setCommunities([]);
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
    } catch {
      // handled cleanly
    }
  }

  const categories = ["All", ...Array.from(new Set(communities.map((c) => c.category)))];
  const filtered = communities.filter((c) => {
    const matchCat = category === "All" || c.category === category;
    const q = query.trim().toLowerCase();
    const matchQ = !q || c.name.toLowerCase().includes(q) || (c.description || "").toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <WorkspaceShell
      area="student"
      title="Explore Communities"
      subtitle="Browse public technology hubs, college groups, and career preparation cohorts."
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search communities..."
            className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm"
          />
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                category === cat ? "bg-[#075BCC] text-white" : "border border-[var(--mastry-border)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <Link href="/community/create" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
          + Create Community
        </Link>
      </div>

      {loading ? (
        <LoadingBlock label="Discovering communities..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#075BCC]">{c.category}</span>
                  <StatusBadge status={c.visibility} />
                </div>
                <h3 className="mt-1 text-base font-bold">{c.name}</h3>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">{c.description}</p>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--mastry-muted)]">{c.members_count} members</span>
                {c.is_member ? (
                  <Link href={`/community/${c.id}`} className="text-xs font-semibold text-[#075BCC] underline">
                    Open Server →
                  </Link>
                ) : (
                  <button
                    onClick={() => void join(c.id)}
                    className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Join
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
