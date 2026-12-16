"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function CreateCommunityPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Technology");
  const [visibility, setVisibility] = useState("public");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const created = await apiFetch<{ id: string }>("/communities", {
        method: "POST",
        body: JSON.stringify({ name, category, visibility, description }),
      });
      router.push(`/community/${created.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create community.");
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Create Community Server"
      subtitle="Launch a peer group, study server, or college cohort with text and announcement channels."
    >
      <Card className="max-w-2xl">
        {error && (
          <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
            {error}
          </div>
        )}
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Community Name</label>
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Hyderabad AI Builders 2027"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              >
                <option value="Technology">Technology</option>
                <option value="College Group">College Group</option>
                <option value="Career Prep">Career Prep</option>
                <option value="Projects">Projects</option>
                <option value="Hackathons">Hackathons</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              >
                <option value="public">Public (open to join)</option>
                <option value="private">Private (invite only)</option>
                <option value="college">College Verified</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What will members discuss, build, or prepare for together?"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <button
            disabled={submitting}
            type="submit"
            className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#071B4B] disabled:opacity-50"
          >
            {submitting ? "Creating Server..." : "Create Community"}
          </button>
        </form>
      </Card>
    </WorkspaceShell>
  );
}
