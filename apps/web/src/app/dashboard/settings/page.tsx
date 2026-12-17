"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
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

export default function StudentSettingsPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [orderResult, setOrderResult] = useState<string>("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<PlanItem[]>("/billing/plans")
      .then((all) => setPlans(all.filter((p) => p.audience === "student")))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load plans."))
      .finally(() => setLoading(false));
  }, []);

  async function startUpgrade(code: string) {
    setError("");
    setOrderResult("");
    try {
      const order = await apiFetch<{ order_id: string; plan: string; amount_inr: number }>(
        `/billing/orders?plan_code=${encodeURIComponent(code)}`,
        { method: "POST" }
      );
      setOrderResult(
        `Razorpay checkout order ${order.order_id} created for ${order.plan} (INR ${order.amount_inr}). Payment completes only after verified Razorpay webhook confirmation.`
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not initiate subscription order.");
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Account Settings & Plan"
      subtitle="Manage privacy, security, and your MAstry student subscription."
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <Link
          href="/dashboard/settings/privacy"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
        >
          Privacy & Campus Consent
        </Link>
        <Link
          href="/dashboard/settings/security"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
        >
          Security & Verification
        </Link>
        <Link
          href="/dashboard/notifications"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
        >
          Notification Center
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {orderResult && (
        <div className="mb-4 rounded-xl border border-[#075BCC]/30 bg-[#EFF8FF] p-3 text-sm text-[#071B4B]">
          {orderResult}
        </div>
      )}

      <div className="mb-6">
        <NotificationPreferencesPanel />
      </div>

      {loading ? (
        <LoadingBlock label="Loading subscription options..." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {plans.map((p) => (
            <Card key={p.id}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{p.name}</h2>
                <span className="text-lg font-extrabold text-[#075BCC]">
                  {p.price_inr === 0 ? "Free" : `₹${p.price_inr}/${p.billing_cycle}`}
                </span>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm text-[var(--mastry-muted)]">
                {p.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              {p.price_inr > 0 && (
                <button
                  onClick={() => void startUpgrade(p.code)}
                  className="mt-4 rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071B4B]"
                >
                  Initiate Razorpay Upgrade
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
