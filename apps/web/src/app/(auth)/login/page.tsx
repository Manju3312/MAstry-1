"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch, setSessionToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await apiFetch<{ access_token: string; user: { account_type: string } }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setSessionToken(res.access_token);
      const acct = res.user.account_type;
      if (acct === "admin") router.replace("/admin");
      else if (acct === "institution") router.replace("/campus/dashboard");
      else if (acct === "recruiter" || acct === "employer") router.replace("/recruiter/dashboard");
      else router.replace("/dashboard");
    } catch (e: any) {
      setErr(e.message || "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Sign in to MAstry™</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">Access your Student, Recruiter, Campus, or Admin workspace.</p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        {err && <p className="rounded-xl bg-[#D34E5B]/10 px-3 py-2 text-xs font-medium text-[#D34E5B]">{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white hover:bg-[#071B4B]">
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <div className="mt-4 flex justify-between text-xs text-[var(--mastry-muted)]">
        <Link href="/forgot-password" className="hover:text-[#075BCC]">Forgot password?</Link>
        <Link href="/signup" className="font-semibold text-[#075BCC]">Create account</Link>
      </div>
      <div className="mt-5 rounded-xl bg-[#EFF8FF] p-3 text-[11px] text-[#071B4B]">
        <div className="font-bold">Demo Accounts (Password: Demo@12345)</div>
        <div>Student: student@mastry.in · Recruiter: recruiter@mastry.in</div>
        <div>Campus TPO: tpo@mastry.in · Admin: admin@mastry.in</div>
      </div>
    </div>
  );
}
