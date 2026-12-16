"use client";

import { useEffect, useState } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { apiFetch } from "@/lib/api";

const CATEGORIES = ["", "internship", "hackathon", "competition", "scholarship", "fellowship", "workshop", "campus_recruitment"];

export default function OpportunitiesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [cat, setCat] = useState("");

  useEffect(() => {
    const qs = cat ? `?category=${cat}` : "";
    apiFetch<any[]>(`/api/v1/opportunities${qs}`).then(setItems).catch(() => setItems([]));
  }, [cat]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold">Opportunities</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">Internships, hackathons, competitions, scholarships, fellowships, workshops, and campus drives.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c || "all"}
            type="button"
            onClick={() => setCat(c)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${cat === c ? "bg-[#075BCC] text-white" : "border border-[var(--mastry-border)] bg-[var(--mastry-card)]"}`}
          >
            {c ? c.replaceAll("_", " ") : "All"}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {items.map((o) => (
          <div key={o.id} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-5">
            <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-xs font-bold capitalize text-[#075BCC]">{o.category.replaceAll("_", " ")}</span>
            <h2 className="mt-3 text-base font-bold">{o.title}</h2>
            <p className="mt-1 text-xs text-[var(--mastry-muted)]">{o.description}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--mastry-muted)]">
              <span className="inline-flex items-center gap-1"><MapPin size={12} /> {o.location || o.mode}</span>
              {o.deadline_at && <span className="inline-flex items-center gap-1"><CalendarDays size={12} /> {new Date(o.deadline_at).toLocaleDateString()}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
