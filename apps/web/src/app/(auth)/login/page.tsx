"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { OAuthButtons } from "@/components/OAuthButtons";
import { apiFetch, setSessionToken } from "@/lib/api";
import { validateRoleEmail } from "@/lib/emailPolicy";
import {
  PERSONAS,
  areaHomeHref,
  canAccessArea,
  homeHrefForUser,
  personaByKey,
  type LoginPersonaKey,
  type WorkspaceUser,
} from "@/lib/roles";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const ROLE_PARAM_MAP: Record<string, LoginPersonaKey> = Object.fromEntries(
  PERSONAS.flatMap((p) => p.roleParamAliases.map((alias) => [alias, p.key])),
);

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [personaKey, setPersonaKey] = useState<LoginPersonaKey>("student");

  useEffect(() => {
    const role = new URLSearchParams(window.location.search).get("role");
    const mapped = role ? ROLE_PARAM_MAP[role] : undefined;
    if (mapped) setPersonaKey(mapped);
  }, []);

  const active = personaByKey(personaKey);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (active.requiresOfficialEmail) {
      const emailError = validateRoleEmail(email, active.accountType);
      if (emailError) {
        setErr(emailError);
        return;
      }
    }
    setBusy(true);
    setErr("");
    try {
      const res = await apiFetch<{
        access_token: string;
        user: WorkspaceUser;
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
      if (canAccessArea(res.user, active.workspaceArea)) {
        router.replace(areaHomeHref(active.workspaceArea));
      } else {
        router.replace(homeHrefForUser(res.user));
      }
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
        Choose how you&apos;ll use MAstry, then sign in.
      </p>

      <div className="mt-5 grid gap-2.5">
        {PERSONAS.map((p) => {
          const Icon = p.icon;
          const selected = personaKey === p.key;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setPersonaKey(p.key);
                setErr("");
              }}
              aria-pressed={selected}
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                selected
                  ? "border-[#0056C8] bg-[#EBF2FF] dark:bg-[#132852]"
                  : "border-[var(--mastry-border)] bg-[var(--mastry-bg)] hover:border-[#0056C8]/50"
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  selected
                    ? "bg-[#0056C8] text-white"
                    : "bg-[var(--mastry-light-blue)] text-[#075BCC] dark:text-[#7AD9FF]"
                }`}
              >
                <Icon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-bold ${selected ? "text-[#0056C8] dark:text-[#7AD9FF]" : "text-[var(--mastry-text)]"}`}>
                  {p.label}
                </span>
                <span className="block truncate text-[11px] font-medium text-[var(--mastry-muted)]">{p.description}</span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  p.requiresOfficialEmail
                    ? "bg-[#C47A13]/10 text-[#C47A13] dark:bg-amber-500/15 dark:text-amber-300"
                    : "bg-[#138A62]/10 text-[#138A62] dark:bg-emerald-500/15 dark:text-emerald-300"
                }`}
              >
                {p.badge}
              </span>
            </button>
          );
        })}
      </div>

      {active.requiresOfficialEmail && (
        <p className="mt-3 rounded-xl bg-[#C47A13]/10 px-3 py-2 text-[11px] font-medium text-[#C47A13] dark:bg-amber-500/15 dark:text-amber-300">
          {active.emailNotice}
        </p>
      )}

      <form onSubmit={submit} className="mt-4 space-y-3.5">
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
            placeholder={active.emailPlaceholder}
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
          {busy ? "Signing in..." : `Sign in as ${active.label}`}
        </button>
      </form>
      <OAuthButtons mode="login" workspace={active.workspaceArea} onError={setErr} />
      <p className="mt-5 text-center text-xs text-[var(--mastry-muted)]">
        New to MAstry™?{" "}
        <Link href="/signup" className="font-semibold text-[#075BCC] hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
