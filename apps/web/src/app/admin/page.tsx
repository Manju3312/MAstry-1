"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, isAdminAccount } from "@/lib/api";
import { useRealtimeTopics } from "@/lib/realtime";

interface RoleRequestRow {
  id: string;
  user_name: string;
  user_email: string;
  requested_role: string;
  organization_name?: string | null;
  status: string;
}

interface OrgVerRow {
  id: string;
  organization_name: string;
  registration_ref?: string | null;
  status: string;
}

interface JobVerRow {
  id: string;
  job_title: string;
  company_name: string;
  status: string;
}

interface ProfileVerRow {
  id: string;
  user_name: string;
  user_email: string;
  verification_kind: string;
  verification_method: string;
  status: string;
}

export default function AdminConsolePage() {
  const { user, loading: authLoading } = useAuth();
  const [roleReqs, setRoleReqs] = useState<RoleRequestRow[]>([]);
  const [orgVers, setOrgVers] = useState<OrgVerRow[]>([]);
  const [jobVers, setJobVers] = useState<JobVerRow[]>([]);
  const [profileVers, setProfileVers] = useState<ProfileVerRow[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    if (!user || !isAdminAccount(user)) return;
    try {
      const [rr, ov, jv, pv] = await Promise.all([
        apiFetch<RoleRequestRow[]>("/admin/role-requests?status=pending"),
        apiFetch<OrgVerRow[]>("/admin/organization-verifications?status=pending"),
        apiFetch<JobVerRow[]>("/admin/job-verifications?status=pending"),
        apiFetch<ProfileVerRow[]>("/admin/profile-verifications?status=pending"),
      ]);
      setRoleReqs(rr.filter((x) => x.status === "pending"));
      setOrgVers(ov.filter((x) => x.status === "pending"));
      setJobVers(jv.filter((x) => x.status === "pending"));
      setProfileVers(pv.filter((x) => x.status === "pending"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load admin queues.");
    }
  }, [user]);

  useRealtimeTopics(user && isAdminAccount(user) ? ["admin:queues"] : [], (msg) => {
    if (msg.event === "verification.updated") {
      void loadAll();
    }
  });

  useEffect(() => {
    if (!user || !isAdminAccount(user)) return;
    let active = true;
    async function init() {
      try {
        const [rr, ov, jv, pv] = await Promise.all([
          apiFetch<RoleRequestRow[]>("/admin/role-requests?status=pending"),
          apiFetch<OrgVerRow[]>("/admin/organization-verifications?status=pending"),
          apiFetch<JobVerRow[]>("/admin/job-verifications?status=pending"),
          apiFetch<ProfileVerRow[]>("/admin/profile-verifications?status=pending"),
        ]);
        if (!active) return;
        setRoleReqs(rr.filter((x) => x.status === "pending"));
        setOrgVers(ov.filter((x) => x.status === "pending"));
        setJobVers(jv.filter((x) => x.status === "pending"));
        setProfileVers(pv.filter((x) => x.status === "pending"));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load admin queues.");
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user]);

  async function decide(
    kind: "role-requests" | "organization-verifications" | "job-verifications" | "profile-verifications",
    id: string,
    approve: boolean
  ) {
    setError("");
    setNotice("");
    try {
      await apiFetch(`/admin/${kind}/${id}/${approve ? "approve" : "reject"}`, {
        method: "POST",
        body: JSON.stringify({
          decision: approve ? "approve" : "reject",
          note: approve ? "Approved by MHAstry Admin" : "Rejected by MHAstry Admin",
        }),
      });
      setNotice("Decision recorded.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  if (authLoading) return <div className="mx-auto max-w-6xl px-4 py-10"><div className="h-64 animate-pulse rounded-3xl bg-white" /></div>;

  if (!user || !isAdminAccount(user)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 space-y-4">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#075BCC]" />
          <h1 className="text-xl font-extrabold text-[#061A48]">Admin Moderation Only</h1>
          <p className="text-xs text-[#5A6B8C]">Sign in with an administrator account to moderate verifications.</p>
          <a href="/login?next=/admin" className="mastry-ribbon-gradient inline-block rounded-xl px-5 py-2 text-xs font-bold text-white">
            Sign in
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="rounded-3xl border border-[#DCE6F5] bg-white p-6">
        <h1 className="text-2xl font-extrabold text-[#061A48]">Platform Moderation Console</h1>
        <p className="text-xs text-[#5A6B8C]">
          Review pending Recruiter role requests, Company verifications, Job submissions, and Student IDs.
        </p>
      </div>

      {notice && <div className="rounded-xl bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{notice}</div>}
      {error && <div className="rounded-xl bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">{error}</div>}

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        <section className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#061A48]">Recruiter Requests ({roleReqs.length})</h2>
          {roleReqs.map((r) => (
            <div key={r.id} className="rounded-xl bg-[#F8FAFE] p-3 text-xs space-y-1.5">
              <p className="font-bold text-[#061A48]">{r.user_name}</p>
              <p className="text-[#5A6B8C]">{r.user_email} · {r.requested_role}</p>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => void decide("role-requests", r.id, true)} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Approve</button>
                <button type="button" onClick={() => void decide("role-requests", r.id, false)} className="rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-700">Reject</button>
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#061A48]">Companies ({orgVers.length})</h2>
          {orgVers.map((o) => (
            <div key={o.id} className="rounded-xl bg-[#F8FAFE] p-3 text-xs space-y-1.5">
              <p className="font-bold text-[#061A48]">{o.organization_name}</p>
              <p className="text-[#5A6B8C]">Ref: {o.registration_ref || "N/A"}</p>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => void decide("organization-verifications", o.id, true)} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Approve</button>
                <button type="button" onClick={() => void decide("organization-verifications", o.id, false)} className="rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-700">Reject</button>
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#061A48]">Jobs ({jobVers.length})</h2>
          {jobVers.map((j) => (
            <div key={j.id} className="rounded-xl bg-[#F8FAFE] p-3 text-xs space-y-1.5">
              <p className="font-bold text-[#061A48]">{j.job_title}</p>
              <p className="text-[#5A6B8C]">{j.company_name}</p>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => void decide("job-verifications", j.id, true)} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Approve</button>
                <button type="button" onClick={() => void decide("job-verifications", j.id, false)} className="rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-700">Reject</button>
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#061A48]">Student IDs ({profileVers.length})</h2>
          {profileVers.map((p) => (
            <div key={p.id} className="rounded-xl bg-[#F8FAFE] p-3 text-xs space-y-1.5">
              <p className="font-bold text-[#061A48]">{p.user_name}</p>
              <p className="text-[#5A6B8C]">{p.user_email} · {p.verification_method}</p>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => void decide("profile-verifications", p.id, true)} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Approve</button>
                <button type="button" onClick={() => void decide("profile-verifications", p.id, false)} className="rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-700">Reject</button>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
