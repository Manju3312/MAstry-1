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
  workspace = "",
  onError,
}: {
  mode: "login" | "signup";
  accountType?: string;
  organizationName?: string;
  organizationWebsite?: string;
  acceptedTerms?: boolean;
  nextPath?: string;
  workspace?: string;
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
          workspace,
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
      onError?.(err instanceof Error ? err.message : "OAuth sign-in failed.");
      setBusyProvider(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative my-4 flex items-center justify-center">
        <span className="w-full border-t border-[var(--mastry-border)]" />
        <span className="shrink-0 bg-[var(--mastry-card)] px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--mastry-muted)]">
          Or continue with
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busyProvider !== null}
          onClick={() => void startOAuth("google")}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2.5 text-xs font-semibold transition-colors duration-150 hover:border-[#075BCC] hover:bg-[var(--mastry-light-blue)] active:scale-[0.98] disabled:opacity-50"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          <span>{busyProvider === "google" ? "Redirecting..." : "Google"}</span>
        </button>
        <button
          type="button"
          disabled={busyProvider !== null}
          onClick={() => void startOAuth("github")}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2.5 text-xs font-semibold transition-colors duration-150 hover:border-[#075BCC] hover:bg-[var(--mastry-light-blue)] active:scale-[0.98] disabled:opacity-50"
        >
          <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
          </svg>
          <span>{busyProvider === "github" ? "Redirecting..." : "GitHub"}</span>
        </button>
      </div>
    </div>
  );
}
