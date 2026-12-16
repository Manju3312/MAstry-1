"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch, clearSessionToken } from "@/lib/api";

interface Invitation {
  id: string;
  institution_name: string;
  city: string | null;
  student_roll: string | null;
  status: string;
  consent_granted: boolean;
}

export default function PrivacySettingsPage() {
  const router = useRouter();
  const [visibility, setVisibility] = useState("public");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [prof, invs] = await Promise.all([
        apiFetch<{ visibility: string }>("/profiles/me"),
        apiFetch<Invitation[]>("/campus/invitations"),
      ]);
      setVisibility(prof.visibility || "public");
      setInvitations(invs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load privacy settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveVisibility(next: string) {
    setVisibility(next);
    setMessage("");
    try {
      await apiFetch("/profiles/me", { method: "PUT", body: JSON.stringify({ visibility: next }) });
      setMessage(`Profile visibility updated to "${next}".`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save visibility.");
    }
  }

  async function respondInvitation(id: string, decision: "accept" | "decline" | "revoke") {
    setMessage("");
    try {
      await apiFetch(`/campus/invitations/${id}/respond?decision=${decision}`, { method: "POST" });
      setMessage(`Campus placement consent updated (${decision}).`);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to update campus consent.");
    }
  }

  async function requestDeletion() {
    if (!window.confirm("Mark your MAstry account for DPDP deletion and sign out?")) return;
    await apiFetch("/profiles/me", { method: "DELETE" });
    clearSessionToken();
    router.push("/");
  }

  return (
    <WorkspaceShell
      area="student"
      title="Privacy & DPDP Data Controls"
      subtitle="Control profile visibility, institutional data sharing consent, and account erasure."
    >
      <div className="mb-4">
        <Link href="/dashboard/settings" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Settings
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-3 text-sm text-[#138A62]">
          {message}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading privacy controls..." />
      ) : (
        <div className="space-y-5">
          <Card>
            <h2 className="text-base font-bold">Profile Visibility</h2>
            <p className="mt-1 text-xs text-[var(--mastry-muted)]">
              Verified employers see your profile when you apply; public visibility allows discovery across verified recruiters.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["public", "recruiters_only", "private"].map((mode) => (
                <button
                  key={mode}
                  onClick={() => void saveVisibility(mode)}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold capitalize ${
                    visibility === mode
                      ? "bg-[#075BCC] text-white"
                      : "border border-[var(--mastry-border)] text-[var(--mastry-text)]"
                  }`}
                >
                  {mode.replaceAll("_", " ")}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-bold">College Placement Cell Consent</h2>
            <p className="mt-1 text-xs text-[var(--mastry-muted)]">
              Institutions cannot inspect your academic profile or placement participation unless you explicitly grant consent below.
            </p>
            <div className="mt-4 space-y-3">
              {invitations.length === 0 ? (
                <p className="text-sm text-[var(--mastry-muted)]">No college placement invitations pending.</p>
              ) : (
                invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{inv.institution_name}</span>
                        <StatusBadge status={inv.status} />
                      </div>
                      <p className="text-xs text-[var(--mastry-muted)]">
                        {inv.city || "India"} {inv.student_roll ? `• Roll: ${inv.student_roll}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {!inv.consent_granted ? (
                        <>
                          <button
                            onClick={() => void respondInvitation(inv.id, "accept")}
                            className="rounded-xl bg-[#138A62] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Grant Consent
                          </button>
                          <button
                            onClick={() => void respondInvitation(inv.id, "decline")}
                            className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                          >
                            Decline
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => void respondInvitation(inv.id, "revoke")}
                          className="rounded-xl border border-[#D34E5B]/40 px-3 py-1.5 text-xs font-semibold text-[#D34E5B]"
                        >
                          Revoke Consent
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="border-[#D34E5B]/30">
            <h2 className="text-base font-bold text-[#D34E5B]">DPDP Data Principal Erasure</h2>
            <p className="mt-1 text-sm text-[var(--mastry-muted)]">
              Under India&apos;s DPDP Act, you may mark your personal account and stored resumes for deletion.
            </p>
            <button
              onClick={() => void requestDeletion()}
              className="mt-4 rounded-xl bg-[#D34E5B] px-4 py-2 text-xs font-semibold text-white"
            >
              Delete My Account
            </button>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
