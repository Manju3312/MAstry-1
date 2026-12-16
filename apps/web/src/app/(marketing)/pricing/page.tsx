"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function PricingPage() {
  const [plans, setPlans] = useState<any[]>([]);
  useEffect(() => {
    apiFetch<any[]>("/api/v1/billing/plans").then(setPlans).catch(() => setPlans([]));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="text-center">
        <h1 className="text-4xl font-extrabold">Simple, Transparent Plans for India</h1>
        <p className="mt-2 text-sm text-[var(--mastry-muted)]">MAstry Free, Pro, Recruit, and Campus — powered by Razorpay.</p>
      </div>
      <div className="mt-10 grid gap-6 md:grid-cols-4">
        {plans.map((p) => (
          <div key={p.code} className="flex flex-col justify-between rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6">
            <div>
              <span className="text-xs font-bold uppercase text-[#075BCC]">{p.audience}</span>
              <h2 className="mt-1 text-xl font-extrabold">{p.name}</h2>
              <div className="mt-3 text-3xl font-extrabold">{p.price_inr === 0 ? "Free" : `₹${p.price_inr.toLocaleString("en-IN")}`}</div>
              <div className="text-xs text-[var(--mastry-muted)]">per {p.billing_cycle}</div>
              <ul className="mt-5 space-y-2 text-sm">
                {(p.features || []).map((f: string) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-[var(--mastry-muted)]">
                    <Check size={14} className="mt-0.5 shrink-0 text-[#138A62]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link href="/signup" className="mt-6 block rounded-xl bg-[#075BCC] py-2.5 text-center text-sm font-bold text-white hover:bg-[#071B4B]">
              Choose {p.name}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
