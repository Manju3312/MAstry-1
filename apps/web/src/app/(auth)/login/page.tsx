"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { OAuthButtons } from "@/components/OAuthButtons";
import { apiFetch, setSessionToken } from "@/lib/api";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await apiFetch<{
        access_token: string;
        user: { account_type: string; pending_role_requests?: Array<{ status: string }> };
        supabase_session?: { access_token: string; refresh_token: string } | null;
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setSessionToken(res.access_token);
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        if (res.supabase_session?.access_token && res.supabase_session?.refresh_token) {
          await supabase.auth
            .setSession({
              access_token: res.supabase_session.access_token,
              refresh_token: res.supabase_session.refresh_token,
            })
            .catch(() => undefined);
        } else {
          await supabase.auth
            .signInWithPassword({ email, password })
            .catch(() => undefined);
        }
      }
      const next = new URLSearchParams(window.location.search).get("next");
      if (next && next.startsWith("/") && !next.startsWith("//")) {
        router.replace(next);
        return;
      }
      const acct = res.user.account_type;
      const hasPendingRole = (res.user.pending_role_requests || []).some((r) => r.status === "pending");
      if (acct === "admin") router.replace("/admin");
      else if (acct === "institution") router.replace("/campus/dashboard");
      else if (acct === "employer") router.replace("/recruiter/company");
      else if (acct === "recruiter") router.replace("/recruiter/dashboard");
      else if (hasPendingRole) router.replace("/pending-approval");
      else router.replace("/dashboard");
    } catch (e: any) {
      setErr(e.message || "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Sign in to MAstry™</h1>
      <p className="mt-1 text-pretty text-sm text-[var(--mastry-muted)]">
        Access your Student, Recruiter, Campus, or Admin workspace.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-3.5">
        <div>
          <label htmlFor="login-email" className="mb-1 block text-xs font-semibold text-[var(--mastry-text)]">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#075BCC]"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-semibold text-[var(--mastry-text)]">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-medium text-[#075BCC] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPw ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2.5 pr-10 text-sm outline-none transition-colors focus:border-[#075BCC]"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--mastry-muted)] hover:text-[var(--mastry-text)]"
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        {err && <p className="rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 px-3 py-2 text-xs font-medium text-[#D34E5B]">{err}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#071B4B] active:scale-[0.99] disabled:opacity-50"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <OAuthButtons mode="login" onError={setErr} />
      <p className="mt-5 text-center text-xs text-[var(--mastry-muted)]">
        New to MAstry™?{" "}
        <Link href="/signup" className="font-semibold text-[#075BCC] hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
