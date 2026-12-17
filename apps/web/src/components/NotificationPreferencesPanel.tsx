"use client";

import { useEffect, useState } from "react";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface NotificationPreferences {
  email_enabled: boolean;
  in_app_enabled: boolean;
  community_mentions: boolean;
  job_alerts: boolean;
  application_updates: boolean;
  interview_notifications: boolean;
  recruiter_notifications: boolean;
  announcements: boolean;
  security_alerts: boolean;
}

const TOGGLES: { key: keyof NotificationPreferences; label: string; hint: string; locked?: boolean }[] = [
  { key: "email_enabled", label: "Email notifications", hint: "Master switch for non-essential emails." },
  { key: "in_app_enabled", label: "In-app notifications", hint: "Notifications inside the MAstry dashboard." },
  { key: "application_updates", label: "Application updates", hint: "Confirmation, stage changes, and decisions on your applications." },
  { key: "interview_notifications", label: "Interview notifications", hint: "Interview invitations and scheduling updates." },
  { key: "job_alerts", label: "Job alerts", hint: "New job recommendations based on your profile." },
  { key: "recruiter_notifications", label: "Recruiter communications", hint: "Messages and updates from employers you engage with." },
  { key: "community_mentions", label: "Community mentions", hint: "Mentions and replies in communities and channels." },
  { key: "announcements", label: "Platform announcements", hint: "Product news and platform updates." },
  { key: "security_alerts", label: "Security alerts", hint: "Sign-in, verification, and account security notices.", locked: true },
];

export function NotificationPreferencesPanel() {
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [savedKey, setSavedKey] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<NotificationPreferences>("/notifications/preferences")
      .then(setPrefs)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load preferences."))
      .finally(() => setLoading(false));
  }, []);

  async function toggle(key: keyof NotificationPreferences) {
    if (!prefs || saving || TOGGLES.find((t) => t.key === key)?.locked) return;
    const previous = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSaving(key);
    setError("");
    setSavedKey(null);
    try {
      const updated = await apiFetch<NotificationPreferences>("/notifications/preferences", {
        method: "PUT",
        body: JSON.stringify({ [key]: next[key] }),
      });
      setPrefs(updated);
      setSavedKey(key);
      setTimeout(() => setSavedKey(null), 2000);
    } catch (e: unknown) {
      setPrefs(previous);
      setError(e instanceof Error ? e.message : "Could not save preference.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold">Notification Preferences</h2>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">
        Choose which email and in-app notifications you receive. Security alerts are always on.
      </p>
      {error && (
        <div className="mt-3 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading || !prefs ? (
        <LoadingBlock label="Loading preferences..." />
      ) : (
        <div className="mt-2 divide-y divide-[var(--mastry-border)]">
          {TOGGLES.map((t) => {
            const checked = prefs[t.key];
            const busy = saving === t.key;
            return (
              <label
                key={t.key}
                className={`flex items-start justify-between gap-4 py-3.5 ${t.locked ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
              >
                <span>
                  <span className="block text-sm font-semibold">{t.label}</span>
                  <span className="mt-0.5 block text-xs text-[var(--mastry-muted)]">{t.hint}</span>
                  {t.locked && <span className="mt-0.5 block text-[11px] font-medium text-[#075BCC]">Required for account security</span>}
                  {savedKey === t.key && <span className="mt-0.5 block text-[11px] font-medium text-emerald-600">Saved</span>}
                </span>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={busy || !!t.locked}
                  onChange={() => void toggle(t.key)}
                  className="mt-1 h-4 w-4 accent-[#075BCC]"
                  aria-label={t.label}
                />
              </label>
            );
          })}
        </div>
      )}
    </Card>
  );
}
