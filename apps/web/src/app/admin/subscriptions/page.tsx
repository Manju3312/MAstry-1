"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  audience: string;
  price_inr: number;
  features: string[];
}

interface AdminSubsPayload {
  subscriptions: Array<{ id: string; user_email: string; plan_code: string; status: string }>;
  payments: Array<{ id: string; user_email: string; provider_order_id: string | null; amount_inr: number; status: string; created_at: string }>;
}

export default function AdminSubscriptionsPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [billing, setBilling] = useState<AdminSubsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([apiFetch<PlanItem[]>("/admin/plans"), apiFetch<AdminSubsPayload>("/admin/subscriptions")])
      .then(([p, b]) => {
        setPlans(p);
        setBilling(b);
      })
      .catch(() => {
        setPlans([]);
        setBilling(null);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell
      area="admin"
      title="Subscriptions & Revenue Ledger"
      subtitle="Configured MAstry plans and Razorpay checkout/payment records."
    >
      {loading ? (
        <LoadingBlock label="Loading billing catalog and transactions..." />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => (
              <Card key={p.id}>
                <span className="text-xs font-semibold uppercase text-[#075BCC]">{p.audience}</span>
                <h3 className="mt-1 text-base font-bold">{p.name}</h3>
                <p className="mt-1 text-xl font-extrabold">₹{p.price_inr}</p>
                <p className="mt-2 text-xs text-[var(--mastry-muted)]">{p.features.slice(0, 3).join(" • ")}</p>
              </Card>
            ))}
          </div>

          <Card>
            <h2 className="mb-3 text-base font-bold">Recent Payment Orders</h2>
            {!billing || billing.payments.length === 0 ? (
              <p className="text-sm text-[var(--mastry-muted)]">No Razorpay orders created yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--mastry-border)] text-[var(--mastry-muted)]">
                      <th className="py-2">User</th>
                      <th className="py-2">Order ID</th>
                      <th className="py-2">Amount</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {billing.payments.map((pay) => (
                      <tr key={pay.id} className="border-b border-[var(--mastry-border)]">
                        <td className="py-2">{pay.user_email}</td>
                        <td className="py-2 font-mono">{pay.provider_order_id}</td>
                        <td className="py-2 font-semibold">₹{pay.amount_inr}</td>
                        <td className="py-2">
                          <StatusBadge status={pay.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
