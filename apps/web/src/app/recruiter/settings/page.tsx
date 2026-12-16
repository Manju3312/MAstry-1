"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  audience: string;
  price_inr: number;
  billing_cycle: string;
  features: string[];
}

export default function RecruiterSettingsPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [orderNotice, setOrderNotice] = useState("");

  useEffect(() => {
    apiFetch<PlanItem[]>("/billing/plans")
      .then((all) => setPlans(all.filter((p) => p.audience === "employer")))
      .catch(() => {});
  }, []);

  async function upgrade(code: string) {
    const order = await apiFetch<{ order_id: string; plan: string; amount_inr: number }>(
      `/billing/orders?plan_code=${encodeURIComponent(code)}`,
      { method: "POST" }
    );
    setOrderNotice(
      `Order ${order.order_id} created for ${order.plan} (INR ${order.amount_inr}). Webhook verification activates billing.`
    );
  }

  return (
    <WorkspaceShell
      area="recruiter"
      title="Recruiter Settings & Billing"
      subtitle="Manage team permissions, employer verification, and MAstry Recruit plans."
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <Link href="/recruiter/team" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold">
          Manage Hiring Team
        </Link>
        <Link href="/recruiter/company" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold">
          Company Profile
        </Link>
        <Link href="/recruiter/company/verification" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold">
          Verification Dossier
        </Link>
      </div>

      {orderNotice && <div className="mb-4 rounded-xl bg-[#EFF8FF] p-3 text-sm text-[#071B4B]">{orderNotice}</div>}

      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((p) => (
          <Card key={p.id}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{p.name}</h2>
              <span className="text-lg font-extrabold text-[#075BCC]">₹{p.price_inr}/{p.billing_cycle}</span>
            </div>
            <ul className="mt-3 space-y-1 text-sm text-[var(--mastry-muted)]">
              {p.features.map((f) => (
                <li key={f}>• {f}</li>
              ))}
            </ul>
            <button
              onClick={() => void upgrade(p.code)}
              className="mt-4 rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white"
            >
              Upgrade via Razorpay
            </button>
          </Card>
        ))}
      </div>
    </WorkspaceShell>
  );
}
