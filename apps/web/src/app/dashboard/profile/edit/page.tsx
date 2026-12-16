"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function EditProfilePage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", headline: "", college_name: "", degree: "", branch: "", graduation_year: "2027", cgpa: "", skills: "", preferred_locations: "", visibility: "public" });
  const [msg, setMsg] = useState("");

  useEffect(() => {
    apiFetch<any>("/api/v1/profiles/me")
      .then((p) => {
        setForm({
          full_name: p.full_name || "",
          headline: p.headline || "",
          college_name: p.college_name || "",
          degree: p.degree || "",
          branch: p.branch || "",
          graduation_year: String(p.graduation_year || 2027),
          cgpa: p.cgpa != null ? String(p.cgpa) : "",
          skills: (p.skills || []).join(", "),
          preferred_locations: (p.preferred_locations || []).join(", "),
          visibility: p.visibility || "public",
        });
      })
      .catch(() => undefined);
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/profiles/me", {
        method: "PUT",
        body: JSON.stringify({
          full_name: form.full_name,
          headline: form.headline,
          college_name: form.college_name,
          degree: form.degree,
          branch: form.branch,
          graduation_year: Number(form.graduation_year) || null,
          cgpa: form.cgpa ? Number(form.cgpa) : null,
          skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_locations: form.preferred_locations.split(",").map((s) => s.trim()).filter(Boolean),
          visibility: form.visibility,
        }),
      });
      setMsg("Profile saved!");
      router.push("/dashboard/profile");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Failed to save profile.");
    }
  }

  return (
    <WorkspaceShell area="student" title="Edit Career Profile">
      <Card>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="Headline" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={form.college_name} onChange={(e) => setForm({ ...form, college_name: e.target.value })} placeholder="College" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} placeholder="Degree" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} placeholder="Branch" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={form.graduation_year} onChange={(e) => setForm({ ...form, graduation_year: e.target.value })} placeholder="Graduation year" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value })} placeholder="CGPA" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
            <option value="public">Public to Verified Employers</option>
            <option value="recruiters_only">Recruiters Only</option>
            <option value="private">Private</option>
          </select>
          <input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="Skills (comma separated)" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm sm:col-span-2" />
          <input value={form.preferred_locations} onChange={(e) => setForm({ ...form, preferred_locations: e.target.value })} placeholder="Preferred locations" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm sm:col-span-2" />
          {msg && <p className="text-xs text-[#138A62] sm:col-span-2">{msg}</p>}
          <button type="submit" className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-bold text-white sm:w-44">Save Profile</button>
        </form>
      </Card>
    </WorkspaceShell>
  );
}
