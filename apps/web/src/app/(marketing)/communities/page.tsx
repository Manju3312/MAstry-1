"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function CommunitiesDiscoveryPage() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    apiFetch<any[]>("/api/v1/communities").then(setItems).catch(() => setItems([]));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold">Discover Student Communities</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">College groups, technology channels, career prep, and project builders.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {items.map((c) => (
          <div key={c.id} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5">
            <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-xs font-bold text-[#075BCC]">{c.category}</span>
            <h2 className="mt-3 text-lg font-bold">{c.name}</h2>
            <p className="mt-1 text-sm text-[var(--mastry-muted)]">{c.description}</p>
            <div className="mt-4 flex items-center justify-between text-xs text-[var(--mastry-muted)]">
              <span className="inline-flex items-center gap-1"><Users size={13} /> {c.members_count} members</span>
              <Link href="/community" className="font-bold text-[#075BCC] hover:underline">Open Community →</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
