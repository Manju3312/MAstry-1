"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MapPin, Search, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function PublicJobsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [type, setType] = useState("");
  const [mode, setMode] = useState("");
  const [loading, setLoading] = useState(true);

  async function load(nextQ = q, nextCity = city) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (nextQ) params.set("q", nextQ);
      if (nextCity) params.set("city", nextCity);
      if (type) params.set("employment_type", type);
      if (mode) params.set("work_mode", mode);
      const res = await apiFetch<{ items: any[] }>(`/api/v1/jobs?${params.toString()}`);
      setItems(res.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get("q") || "";
    const initialCity = sp.get("city") || "";
    setQ(initialQ);
    setCity(initialCity);
    void load(initialQ, initialCity);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-extrabold">Verified Jobs &amp; Internships</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">Every listing is moderated and tied to a verified organization.</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
        className="mt-6 grid gap-3 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-4 sm:grid-cols-5"
      >
        <div className="flex items-center gap-2 rounded-xl border border-[var(--mastry-border)] px-3 sm:col-span-2">
          <Search size={16} className="text-[var(--mastry-muted)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, skill, company..." className="w-full bg-transparent py-2 text-sm outline-none" />
        </div>
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="rounded-xl border border-[var(--mastry-border)] bg-transparent px-3 py-2 text-sm outline-none" />
        <select value={mode} onChange={(e) => setMode(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm">
          <option value="">All modes</option>
          <option value="remote">Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">Onsite</option>
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm">
          <option value="">All types</option>
          <option value="internship">Internship</option>
          <option value="fresher">Fresher</option>
          <option value="full_time">Full-time</option>
        </select>
        <button type="submit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#071B4B] sm:col-span-5 sm:w-40">
          Apply Filters
        </button>
      </form>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          <p className="text-sm text-[var(--mastry-muted)]">Loading jobs...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-[var(--mastry-muted)]">No matching verified jobs found.</p>
        ) : (
          items.map((j) => (
            <div key={j.id} className="flex flex-col justify-between rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold">{j.title}</h2>
                    <p className="text-xs font-medium text-[var(--mastry-muted)]">{j.company_name}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-semibold text-[#138A62]">
                    <ShieldCheck size={12} /> Verified
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-[var(--mastry-muted)]">{j.description}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--mastry-muted)]">
                  <span className="inline-flex items-center gap-1"><MapPin size={12} /> {j.city || j.country}</span>
                  <span>· {j.work_mode}</span>
                  <span>· {j.employment_type.replaceAll("_", " ")}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(j.required_skills || []).map((s: string) => (
                    <span key={s} className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-xs font-semibold text-[#075BCC]">{s}</span>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex gap-2 border-t border-[var(--mastry-border)] pt-3">
                <Link href={`/jobs/${j.slug}`} className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]">
                  View Details
                </Link>
                <Link href={`/dashboard/ai-agent?jobId=${j.id}`} className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]">
                  Tailor Resume with AI
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
