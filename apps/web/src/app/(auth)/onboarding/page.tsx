"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";

export default function OnboardingPage() {
  const router = useRouter();
  const [college, setCollege] = useState("");
  const [degree, setDegree] = useState("B.Tech");
  const [branch, setBranch] = useState("CSE");
  const [gradYear, setGradYear] = useState("2027");
  const [skills, setSkills] = useState("Python, SQL, React");
  const [roles, setRoles] = useState("AI Engineer Intern, Full-Stack Developer");
  const [locations, setLocations] = useState("Hyderabad, Remote");
  const [workArr, setWorkArr] = useState("hybrid");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<any>("/api/v1/profiles/me")
      .then((p) => {
        if (p.college_name) setCollege(p.college_name);
        if (p.degree) setDegree(p.degree);
        if (p.branch) setBranch(p.branch);
        if (p.graduation_year) setGradYear(String(p.graduation_year));
        if (p.skills?.length) setSkills(p.skills.join(", "));
        if (p.preferred_roles?.length) setRoles(p.preferred_roles.join(", "));
        if (p.preferred_locations?.length) setLocations(p.preferred_locations.join(", "));
        if (p.work_arrangement) setWorkArr(p.work_arrangement);
      })
      .catch(() => undefined);
  }, []);

  async function save(e: FormEvent, finish: boolean) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await apiFetch("/api/v1/profiles/me", {
        method: "PUT",
        body: JSON.stringify({
          college_name: college,
          degree,
          branch,
          graduation_year: Number(gradYear) || 2027,
          skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_roles: roles.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_locations: locations.split(",").map((s) => s.trim()).filter(Boolean),
          work_arrangement: workArr,
          onboarding_completed: finish,
          onboarding_step: finish ? 4 : 2,
        }),
      });
      if (resumeFile) {
        const fd = new FormData();
        fd.append("file", resumeFile);
        await apiFetch("/api/v1/resumes/upload", { method: "POST", body: fd });
      }
      if (finish) router.replace("/dashboard");
      else setMsg("Progress saved! You can continue later.");
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Student Onboarding</h1>
      <p className="mt-1 text-xs text-[var(--mastry-muted)]">Complete your academic details, skills, preferences, and default resume.</p>
      <form onSubmit={(e) => void save(e, true)} className="mt-4 space-y-3">
        <input value={college} onChange={(e) => setCollege(e.target.value)} placeholder="College / University" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <div className="grid grid-cols-3 gap-2">
          <input value={degree} onChange={(e) => setDegree(e.target.value)} placeholder="Degree" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Branch" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <input value={gradYear} onChange={(e) => setGradYear(e.target.value)} placeholder="Year" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        </div>
        <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Skills (comma-separated)" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <input value={roles} onChange={(e) => setRoles(e.target.value)} placeholder="Preferred roles" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <input value={locations} onChange={(e) => setLocations(e.target.value)} placeholder="Preferred locations" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <select value={workArr} onChange={(e) => setWorkArr(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm">
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
            <option value="onsite">Onsite</option>
            <option value="any">Any</option>
          </select>
        </div>
        <label className="block rounded-xl border border-dashed border-[var(--mastry-border)] p-3 text-xs">
          <span className="font-semibold">Upload Default Resume (PDF/DOCX/TXT)</span>
          <input type="file" accept=".pdf,.docx,.txt" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} className="mt-1 block w-full" />
        </label>
        {msg && <p className="text-xs text-[#075BCC]">{msg}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={(e) => void save(e as any, false)} disabled={busy} className="flex-1 rounded-xl border border-[var(--mastry-border)] py-2.5 text-xs font-bold">Save Progress</button>
          <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-[#075BCC] py-2.5 text-xs font-bold text-white">Finish &amp; Enter Dashboard</button>
        </div>
      </form>
    </div>
  );
}
