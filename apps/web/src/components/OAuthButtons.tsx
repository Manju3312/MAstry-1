"use client";

import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export function OAuthButtons({
  mode,
  accountType = "student",
  organizationName = "",
  organizationWebsite = "",
  acceptedTerms = true,
  nextPath = "",
  onError,
}: {
  mode: "login" | "signup";
  accountType?: string;
  organizationName?: string;
  organizationWebsite?: string;
  acceptedTerms?: boolean;
  nextPath?: string;
  onError?: (msg: string) => void;
}) {
  const [busyProvider, setBusyProvider] = useState<"google" | "github" | null>(null);

  async function startOAuth(provider: "google" | "github") {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      onError?.("Supabase OAuth client is not configured.");
      return;
    }
    if (mode === "signup" && !acceptedTerms) {
      onError?.("Accept the Privacy Policy and Terms before continuing.");
      return;
    }

    setBusyProvider(provider);
    onError?.("");
    try {
      sessionStorage.setItem(
        "mastry_oauth_intent",
        JSON.stringify({
          mode,
          accountType,
          organizationName: organizationName.trim(),
          organizationWebsite: organizationWebsite.trim(),
          acceptedTerms,
          nextPath,
        }),
      );

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        onError?.(error.message || `Could not start ${provider} sign-in.`);
        setBusyProvider(null);
      }
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : `OAuth sign-in failed.`);
      setBusyProvider(null);
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="relative my-4 flex items-center justify-center">
        <span className="w-full border-t border-[var(--mastry-border)]" />
        <span className="bg-[var(--mastry-card)] px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--mastry-muted)]">
          Or continue with OAuth
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busyProvider !== null}
          onClick={() => void startOAuth("google")}
          className="flex items-center justify-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2.5 text-xs font-bold hover:border-[#075BCC] disabled:opacity-50"
        >
          <span>{busyProvider === "google" ? "Redirecting..." : "Google"}</span>
        </button>
        <button
          type="button"
          disabled={busyProvider !== null}
          onClick={() => void startOAuth("github")}
          className="flex items-center justify-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2.5 text-xs font-bold hover:border-[#075BCC] disabled:opacity-50"
        >
          <span>{busyProvider === "github" ? "Redirecting..." : "GitHub"}</span>
        </button>
      </div>
    </div>
  );
}
