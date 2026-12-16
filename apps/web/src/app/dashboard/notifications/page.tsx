"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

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
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<NotificationItem[]>("/notifications");
      setItems(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function markRead(id: string) {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "POST" });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch {
      // ignore transient error
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Notifications"
      subtitle="Application updates, interview invites, AI agent approvals, and campus invitations."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading notifications..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="Notifications appear here when recruiters update your applications or the AI agent prepares items for approval."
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
                  <p className="mt-1 text-sm text-[var(--mastry-muted)]">{n.body}</p>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {n.action_url && (
                    <Link
                      href={n.action_url}
                      className="rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Open
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      onClick={() => void markRead(n.id)}
                      className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                    >
                      Mark Read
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
