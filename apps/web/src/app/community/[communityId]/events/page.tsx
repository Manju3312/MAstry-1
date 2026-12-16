"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CommunityDetail {
  id: string;
  name: string;
  events: Array<{ id: string; title: string; description: string | null; starts_at: string; location: string | null }>;
}

export default function CommunityEventsPage() {
  const { communityId } = useParams<{ communityId: string }>();
  const [comm, setComm] = useState<CommunityDetail | null>(null);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [location, setLocation] = useState("Online • MAstry Live");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<CommunityDetail>(`/communities/${communityId}`);
      setComm(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load events.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (communityId) void load();
  }, [communityId]);

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const iso = startsAt ? new Date(startsAt).toISOString() : new Date(Date.now() + 86400000).toISOString();
      await apiFetch(`/communities/${communityId}/events`, {
        method: "POST",
        body: JSON.stringify({ title, description, starts_at: iso, location }),
      });
      setTitle("");
      setDescription("");
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not schedule event.");
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title={comm ? `${comm.name} — Events` : "Community Events"}
      subtitle="Study jams, resume teardowns, and peer mock interview circles."
    >
      <div className="mb-4">
        <Link href={`/community/${communityId}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Server
        </Link>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading events..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2 space-y-3">
            <h2 className="text-base font-bold">Upcoming Events</h2>
            {comm?.events.length === 0 ? (
              <p className="text-sm text-[var(--mastry-muted)]">No events scheduled yet.</p>
            ) : (
              comm?.events.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-[var(--mastry-border)] p-4">
                  <h3 className="text-sm font-bold">{ev.title}</h3>
                  <p className="mt-1 text-xs text-[#075BCC]">
                    {new Date(ev.starts_at).toLocaleString()} • {ev.location || "Online"}
                  </p>
                  {ev.description && <p className="mt-1 text-sm text-[var(--mastry-muted)]">{ev.description}</p>}
                </div>
              ))
            )}
          </Card>

          <Card>
            <h2 className="text-base font-bold">Host Community Event</h2>
            <form onSubmit={(e) => void createEvent(e)} className="mt-3 space-y-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event title"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location or link"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Agenda..."
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-sm font-semibold text-white">
                Publish Event
              </button>
            </form>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
