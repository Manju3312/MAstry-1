"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, type AuthUser, isRecruiterAccount } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";

function CallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthSession } = useAuth();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function exchange() {
      const sb = getSupabaseClient();
      if (!sb) {
        if (active) setError("Supabase client is not configured.");
        return;
      }
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        if (active) setError("No OAuth session found. Try signing in again.");
        return;
      }
      const role = searchParams.get("role") === "recruiter" ? "recruiter" : "student";
      try {
        const res = await apiFetch<{ access_token: string; user: AuthUser }>("/auth/oauth/exchange", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ access_token: token, account_type: role, accepted_terms: true }),
        });
        setAuthSession(res.access_token, res.user);
        const nextPath = searchParams.get("next");
        if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
          router.push(nextPath);
          return;
        }
        const { isAdminAccount } = await import("@/lib/api");
        router.push(isAdminAccount(res.user) ? "/admin" : isRecruiterAccount(res.user) ? "/recruiter" : "/dashboard");
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "OAuth sign in failed.");
      }
    }
    void exchange();
    return () => {
      active = false;
    };
  }, [router, searchParams, setAuthSession]);

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      {error ? (
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm font-semibold text-red-700">
          {error}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DCE6F5] bg-white p-6 text-sm font-semibold text-[#061A48]">
          Completing sign in...
        </div>
      )}
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16 text-center text-sm">Loading...</div>}>
      <CallbackInner />
    </Suspense>
  );
}
