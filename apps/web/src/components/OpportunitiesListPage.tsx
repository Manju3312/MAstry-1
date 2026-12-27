"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Compass, ExternalLink, MapPin, Sparkles } from "lucide-react";
import { apiFetch, type OpportunityItem } from "@/lib/api";
import { useSupabaseTableChanges } from "@/lib/realtime";

export interface OpportunitiesListPageProps {
  defaultCategory?: string;
  pageHeading?: string;
  pageSubtitle?: string;
}

function OpportunitiesPageInner({
  defaultCategory = "",
  pageHeading = "Internships, Fellowships & Hackathons",
  pageSubtitle = "Curated programs, fellowships, and competitions designed to complement verified employment opportunities.",
}: OpportunitiesListPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialKind = searchParams.get("category") || defaultCategory;
  const [items, setItems] = useState<OpportunityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState(initialKind);

  useSupabaseTableChanges(["opportunities"], () => {
    const qs = kind ? `?category=${encodeURIComponent(kind)}` : "";
    void apiFetch<OpportunityItem[] | { items: OpportunityItem[] }>(`/opportunities${qs}`, {
      skipAuth: true,
    })
      .then((res) => setItems(Array.isArray(res) ? res : res.items || []))
      .catch(() => {});
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const qs = kind ? `?category=${encodeURIComponent(kind)}` : "";
        const res = await apiFetch<OpportunityItem[] | { items: OpportunityItem[] }>(`/opportunities${qs}`, {
          skipAuth: true,
        });
        if (active) setItems(Array.isArray(res) ? res : res.items || []);
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [kind]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#075BCC]">
            Career Development &amp; Programs
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-[#061A48]">
            {pageHeading}
          </h1>
          <p className="mt-1 text-sm text-[#5A6B8C]">
            {pageSubtitle}
          </p>
        </div>
        <select
          value={kind}
          onChange={(e) => {
            const val = e.target.value;
            setKind(val);
            router.replace(val ? `/opportunities?category=${encodeURIComponent(val)}` : "/opportunities", { scroll: false });
          }}
          className="rounded-full border border-[#E7E7F1] bg-white px-5 py-2.5 text-sm font-semibold text-[#121224] shadow-xs outline-none focus:border-[#275DF5]"
        >
          <option value="">All Categories</option>
          <option value="internship">Internships</option>
          <option value="hackathon">Hackathons</option>
          <option value="fellowship">Fellowships</option>
          <option value="scholarship">Scholarships</option>
        </select>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          [1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white" />
          ))
        ) : items.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-[#C7D7EE] bg-white p-10 text-center">
            <Compass className="mx-auto h-8 w-8 text-[#075BCC]" />
            <p className="mt-3 text-base font-bold text-[#061A48]">No active programs available at this time</p>
            <p className="mt-1 text-xs text-[#5A6B8C]">
              Explore verified employment requisitions or engage MHAstry AI for a structured career preparation roadmap.
            </p>
            <Link
              href="/ai"
              className="mastry-ribbon-gradient mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              <Sparkles className="h-3.5 w-3.5" /> Launch MHAstry AI
            </Link>
          </div>
        ) : (
          items.map((op) => (
            <div
              key={op.id}
              className="naukri-card flex flex-col justify-between rounded-2xl p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-[#EFF7FF] px-2.5 py-1 text-[11px] font-bold uppercase text-[#075BCC]">
                    {op.category}
                  </span>
                  <span className="text-xs font-semibold text-[#5A6B8C]">{op.mode}</span>
                </div>
                <h2 className="mt-3 text-base font-extrabold text-[#061A48]">{op.title}</h2>
                <p className="mt-1 text-xs font-semibold text-[#5A6B8C]">{op.organizer}</p>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#495A7A]">
                  {op.description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#EEF3FB] pt-3 text-xs">
                <span className="inline-flex items-center gap-1 text-[#5A6B8C]">
                  <MapPin className="h-3.5 w-3.5 text-[#079BEA]" />
                  {op.location || "India / Online"}
                </span>
                {op.apply_url && (
                  <a
                    href={op.apply_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#075BCC] hover:underline"
                  >
                    Details <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function OpportunitiesListPage(props: OpportunitiesListPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-48 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white" />
        </div>
      }
    >
      <OpportunitiesPageInner {...props} />
    </Suspense>
  );
}
