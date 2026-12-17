"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { NotificationPreferencesPanel } from "@/components/NotificationPreferencesPanel";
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

export default function CampusSettingsPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<PlanItem[]>("/billing/plans")
      .then((all) => setPlans(all.filter((p) => p.audience === "institution")))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load institutional plans."));
  }, []);

  async function orderPlan(code: string) {
    setError("");
    setNotice("");
    try {
      const order = await apiFetch<{ order_id: string; plan: string; amount_inr: number }>(
        `/billing/orders?plan_code=${encodeURIComponent(code)}`,
        { method: "POST" }
      );
      setNotice(`Institutional checkout order ${order.order_id} prepared for ${order.plan} (INR ${order.amount_inr}).`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to initiate Razorpay checkout order.");
    }
  }

  return (
    <WorkspaceShell
      area="campus"
      title="Institution Plan & Governance Settings"
      subtitle="DPDP student-consent guardrails and MAstry Campus institutional subscription."
    >
      {error && <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{error}</div>}
      {notice && <div className="mb-4 rounded-xl bg-[#EFF8FF] p-3 text-sm text-[#071B4B]">{notice}</div>}
      <div className="mb-6">
        <NotificationPreferencesPanel />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="text-base font-bold">Student Data Privacy Policy</h2>
          <p className="mt-2 text-sm text-[var(--mastry-muted)]">
            Institution admins can invite enrolled students, publish campaigns, and view consented placement analytics. Private student resumes and third-party job applications are never surfaced without explicit consent.
          </p>
        </Card>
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
              onClick={() => void orderPlan(p.code)}
              className="mt-4 rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white"
            >
              Upgrade MAstry Campus
            </button>
          </Card>
        ))}
      </div>
    </WorkspaceShell>
  );
}
