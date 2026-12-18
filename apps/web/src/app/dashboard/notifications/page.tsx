"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { AlertBanner, Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";
import { resolvePrimaryArea, type WorkspaceArea, type WorkspaceUser } from "@/lib/roles";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  kind: string;
  read: boolean;
  action_url: string | null;
  created_at: string;
}

export default function NotificationsPage() {
  const [area, setArea] = useState<WorkspaceArea>("student");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([
      apiFetch<WorkspaceUser>("/api/v1/users/me").catch(() => null),
      apiFetch<NotificationItem[]>("/api/v1/notifications"),
    ])
      .then(([u, data]) => {
        if (!alive) return;
        if (u) setArea(resolvePrimaryArea(u));
        setItems(data);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Failed to load notifications.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function markRead(id: string) {
    try {
      await apiFetch(`/api/v1/notifications/${id}/read`, { method: "POST" });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch {
      // ignore transient error
    }
  }

  return (
    <WorkspaceShell
      area={area}
      title="Notifications"
      subtitle="Application updates, role approvals, verification alerts, and campus announcements."
    >
      {error && (
        <AlertBanner tone="error" className="mb-4">
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <LoadingBlock label="Loading notifications..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="Notifications appear here when admins review verifications, recruiters update applications, or the AI agent prepares approvals."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n.id} className={n.read ? "opacity-75" : "border-[#075BCC]/40"}>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    {!n.read && <span className="h-2 w-2 rounded-full bg-[#075BCC]" />}
                    <h3 className="text-sm font-bold">{n.title}</h3>
                    <span className="rounded bg-[var(--mastry-bg)] px-2 py-0.5 text-[11px] uppercase text-[var(--mastry-muted)]">
                      {n.kind}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">{n.body}</p>
                  <p className="mt-1 text-[11px] text-[var(--mastry-muted)]">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {n.action_url && (
                    <Link
                      href={n.action_url}
                      className="rounded-lg bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Open
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="rounded-lg border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
