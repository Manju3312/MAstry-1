"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch, setSessionToken } from "@/lib/api";
import { getSupabaseBrowserClient } from "@/lib/supabase";

interface OAuthIntent {
  mode?: "login" | "signup";
  accountType?: string;
  organizationName?: string;
  organizationWebsite?: string;
  acceptedTerms?: boolean;
  nextPath?: string;
}

export default function OAuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Completing Supabase OAuth sign-in and syncing your MAstry database profile...");

  useEffect(() => {
    let active = true;
    async function finishOAuth() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        if (active) setError("Supabase client is not configured.");
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get("error_description") || params.get("error");
      if (oauthError) {
        if (active) setError(oauthError);
        return;
      }

      const code = params.get("code");
      let accessToken: string | undefined;

      if (code) {
        const { data, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exErr) {
          if (active) setError(exErr.message);
          return;
        }
        accessToken = data.session?.access_token;
      } else {
        const { data, error: sessErr } = await supabase.auth.getSession();
        if (sessErr) {
          if (active) setError(sessErr.message);
          return;
        }
        accessToken = data.session?.access_token;
      }

      if (!accessToken) {
        if (active) setError("No active Supabase OAuth session was returned. Please try signing in again.");
        return;
      }

      let intent: OAuthIntent = {};
      try {
        const raw = sessionStorage.getItem("mastry_oauth_intent");
        if (raw) intent = JSON.parse(raw) as OAuthIntent;
        sessionStorage.removeItem("mastry_oauth_intent");
      } catch {
        intent = {};
      }

      try {
        const res = await apiFetch<{
          access_token: string;
          is_new_user: boolean;
          user: { account_type: string; active_roles?: string[]; pending_role_requests?: Array<{ status: string }> };
        }>("/api/v1/auth/oauth/exchange", {
          method: "POST",
          body: JSON.stringify({
            access_token: accessToken,
            account_type: intent.accountType || "student",
            accepted_terms: intent.acceptedTerms ?? true,
            organization_name: intent.organizationName || undefined,
            organization_website: intent.organizationWebsite || undefined,
          }),
        });

        setSessionToken(res.access_token);
        if (!active) return;
        setStatus("Verified! Redirecting to your MAstry workspace...");

        const next = intent.nextPath;
        if (next && next.startsWith("/") && !next.startsWith("//") && !res.is_new_user) {
          router.replace(next);
          return;
        }
        const roles = res.user.active_roles || [];
        const acct = res.user.account_type;
        const hasPendingRole = (res.user.pending_role_requests || []).some((r) => r.status === "pending");
        if (roles.includes("admin") || roles.includes("platform_admin") || acct === "admin") {
          router.replace("/admin");
        } else if (roles.includes("institution_admin") || acct === "institution") {
          router.replace("/campus/dashboard");
        } else if (roles.includes("employer_admin") || acct === "employer") {
          router.replace(res.is_new_user ? "/recruiter/onboarding" : "/recruiter/company");
        } else if (roles.includes("recruiter") || acct === "recruiter") {
          router.replace(res.is_new_user ? "/recruiter/onboarding" : "/recruiter/dashboard");
        } else if (hasPendingRole) {
          router.replace("/pending-approval");
        } else {
          router.replace(res.is_new_user ? "/onboarding" : "/dashboard");
        }
      } catch (err: unknown) {
        await supabase.auth.signOut().catch(() => undefined);
        if (active) {
          setError(err instanceof Error ? err.message : "Could not complete OAuth account synchronization.");
        }
      }
    }

    void finishOAuth();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="space-y-4 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 shadow-sm">
        <h1 className="text-2xl font-extrabold">OAuth Authentication</h1>
        {error ? (
          <div className="space-y-3 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-4 text-sm text-[#D34E5B]">
            <p className="font-semibold">{error}</p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              <Link href="/signup" className="rounded-lg bg-[#075BCC] px-3 py-1.5 font-bold text-white">
                Back to Sign Up
              </Link>
              <Link href="/login" className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-1.5 font-bold text-[var(--mastry-text)]">
                Back to Sign In
              </Link>
            </div>
          </div>
        ) : (
          <p className="rounded-xl bg-[#EFF8FF] p-4 text-sm font-medium text-[#071B4B]">{status}</p>
        )}
      </div>
    </div>
  );
}
