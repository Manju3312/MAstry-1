"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function DashboardOpportunitiesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    apiFetch<any[]>("/api/v1/opportunities").then(setItems).catch(() => setItems([])).finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell area="student" title="Opportunities" subtitle="Hackathons, competitions, fellowships, and campus drives.">
      {loading ? <LoadingBlock /> : (
        <div className="grid gap-4 md:grid-cols-3">
          {items.map((o) => (
            <Card key={o.id}>
              <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-xs font-bold capitalize text-[#075BCC]">{o.category}</span>
              <h2 className="mt-2 font-bold">{o.title}</h2>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">{o.description}</p>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
