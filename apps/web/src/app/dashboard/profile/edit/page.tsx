"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function EditProfilePage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    headline: "",
    bio: "",
    college_name: "",
    degree: "",
    branch: "",
    current_year: "",
    graduation_year: "2027",
    cgpa: "",
    skills: "",
    preferred_roles: "",
    preferred_locations: "",
    work_arrangement: "hybrid",
    visibility: "public",
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    apiFetch<any>("/api/v1/profiles/me")
      .then((p) => {
        setForm({
          full_name: p.full_name || "",
          phone: p.phone || "",
          headline: p.headline || "",
          bio: p.bio || "",
          college_name: p.college_name || "",
          degree: p.degree || "",
          branch: p.branch || "",
          current_year: p.current_year || "",
          graduation_year: String(p.graduation_year || 2027),
          cgpa: p.cgpa != null ? String(p.cgpa) : "",
          skills: (p.skills || []).join(", "),
          preferred_roles: (p.preferred_roles || []).join(", "),
          preferred_locations: (p.preferred_locations || []).join(", "),
          work_arrangement: p.work_arrangement || "hybrid",
          visibility: p.visibility || "public",
        });
      })
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : "Unable to load profile."));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const parsedCgpa = form.cgpa.trim() ? Number(form.cgpa.trim()) : null;
      await apiFetch("/api/v1/profiles/me", {
        method: "PUT",
        body: JSON.stringify({
          full_name: form.full_name,
          phone: form.phone || null,
          headline: form.headline,
          bio: form.bio || null,
          college_name: form.college_name,
          degree: form.degree,
          branch: form.branch,
          current_year: form.current_year || null,
          graduation_year: Number(form.graduation_year) || null,
          cgpa: parsedCgpa !== null && !Number.isNaN(parsedCgpa) ? parsedCgpa : null,
          skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_roles: form.preferred_roles.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_locations: form.preferred_locations.split(",").map((s) => s.trim()).filter(Boolean),
          work_arrangement: form.work_arrangement,
          visibility: form.visibility,
        }),
      });
      setMsg("Profile saved and synced to Supabase!");
      router.push("/dashboard/profile");
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkspaceShell area="student" title="Edit Career Profile">
      <Card>
        <form onSubmit={(e) => void save(e)} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Full Name</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 ..." className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Career Headline</label>
            <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="e.g. B.Tech CSE • Python & React Developer" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">College / University</label>
            <input value={form.college_name} onChange={(e) => setForm({ ...form, college_name: e.target.value })} placeholder="College name" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Degree</label>
            <input value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} placeholder="e.g. B.Tech, MBA, B.Pharm" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Branch / Stream</label>
            <input value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} placeholder="e.g. CSE, ECE, Finance" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Current Year</label>
            <input value={form.current_year} onChange={(e) => setForm({ ...form, current_year: e.target.value })} placeholder="e.g. 3rd Year / Final Year" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Graduation Year</label>
            <input value={form.graduation_year} onChange={(e) => setForm({ ...form, graduation_year: e.target.value })} placeholder="2027" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">CGPA (out of 10)</label>
            <input value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value })} placeholder="e.g. 8.4" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Work Arrangement</label>
            <select value={form.work_arrangement} onChange={(e) => setForm({ ...form, work_arrangement: e.target.value })} className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
              <option value="hybrid">Hybrid</option>
              <option value="remote">Remote</option>
              <option value="onsite">On-site</option>
              <option value="any">Any</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Profile Visibility</label>
            <select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
              <option value="public">Public to Verified Employers</option>
              <option value="recruiters_only">Recruiters Only</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Skills (comma separated)</label>
            <input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="Python, FastAPI, SQL, React" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Preferred Roles (comma separated)</label>
            <input value={form.preferred_roles} onChange={(e) => setForm({ ...form, preferred_roles: e.target.value })} placeholder="AI Engineer Intern, Full-Stack Developer" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Preferred Locations (comma separated)</label>
            <input value={form.preferred_locations} onChange={(e) => setForm({ ...form, preferred_locations: e.target.value })} placeholder="Hyderabad, Bengaluru, Remote" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Bio / Summary</label>
            <textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Short bio highlighting your coursework and projects..." className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </div>
          {err && <p className="text-xs font-semibold text-[#D34E5B] sm:col-span-2">{err}</p>}
          {msg && <p className="text-xs font-semibold text-[#138A62] sm:col-span-2">{msg}</p>}
          <button disabled={saving} type="submit" className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#071B4B] disabled:opacity-50 sm:w-44">
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </Card>
    </WorkspaceShell>
  );
}
