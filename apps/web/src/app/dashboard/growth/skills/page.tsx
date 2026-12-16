"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function GrowthSkillsPage() {
  const [skills, setSkills] = useState<string[]>([]);
  const [recommended, setRecommended] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<{ skills: string[]; recommended_skills: string[] }>("/profiles/me/growth");
      setSkills(data.skills);
      setRecommended(data.recommended_skills);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function persistSkills(next: string[]) {
    setSaving(true);
    setMessage("");
    try {
      await apiFetch("/profiles/me", { method: "PUT", body: JSON.stringify({ skills: next }) });
      setMessage("Skills saved to your student profile.");
      await load();
    } catch {
      setMessage("Unable to update skills right now.");
    } finally {
      setSaving(false);
    }
  }

  function addSkill(name: string) {
    const clean = name.trim();
    if (!clean || skills.some((s) => s.toLowerCase() === clean.toLowerCase())) return;
    setNewSkill("");
    void persistSkills([...skills, clean]);
  }

  function removeSkill(name: string) {
    void persistSkills(skills.filter((s) => s !== name));
  }

  return (
    <WorkspaceShell
      area="student"
      title="Skills Matrix"
      subtitle="Verified skills power job matching, eligibility checks, and honest AI resume tailoring."
    >
      <div className="mb-4">
        <Link href="/dashboard/growth" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Career Growth Overview
        </Link>
      </div>

      {message && (
        <div className="mb-4 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-3 text-sm text-[#138A62]">
          {message}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading skills..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <h2 className="text-base font-bold">Your Verified Skills</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addSkill(newSkill);
              }}
              className="mt-3 flex gap-2"
            >
              <input
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="Add skill (e.g. FastAPI, SQL, PyTorch)"
                className="flex-1 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <button
                disabled={saving}
                type="submit"
                className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white"
              >
                Add
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">
              {skills.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-2 rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#071B4B]"
                >
                  {s}
                  <button
                    disabled={saving}
                    onClick={() => removeSkill(s)}
                    className="text-[#D34E5B] hover:font-bold"
                    title="Remove skill"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-bold">Recommended In-Demand Skills</h2>
            <p className="mt-1 text-xs text-[var(--mastry-muted)]">
              Click any verified technology you already know to add it to your profile.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {recommended.length === 0 ? (
                <p className="text-sm text-[#138A62]">You cover all baseline recommended skills!</p>
              ) : (
                recommended.map((s) => (
                  <button
                    key={s}
                    disabled={saving}
                    onClick={() => addSkill(s)}
                    className="rounded-full border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold hover:border-[#075BCC] hover:text-[#075BCC]"
                  >
                    + Add {s}
                  </button>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
