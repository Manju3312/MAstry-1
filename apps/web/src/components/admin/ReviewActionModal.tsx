"use client";

import { useState } from "react";

export interface ReviewActionState {
  title: string;
  description: string;
  actionLabel: string;
  tone: "approve" | "reject" | "warn";
  requireNote?: boolean;
  defaultNote?: string;
  onConfirm: (note: string) => Promise<void>;
}

function ReviewActionDialog({
  action,
  onClose,
}: {
  action: ReviewActionState;
  onClose: () => void;
}) {
  const [note, setNote] = useState(action.defaultNote || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (action.requireNote && !note.trim()) {
      setError("Please enter a review reason or feedback note before confirming.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await action.onConfirm(note.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  const btnStyle =
    action.tone === "approve"
      ? "bg-[#138A62] text-white hover:bg-[#0f704f]"
      : action.tone === "warn"
      ? "bg-[#C47A13] text-white hover:bg-[#a6660e]"
      : "bg-[#D34E5B] text-white hover:bg-[#b53e4a]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071B4B]/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 shadow-xl">
        <h3 className="text-base font-extrabold text-[var(--mastry-text)]">{action.title}</h3>
        <p className="mt-1.5 text-xs text-[var(--mastry-muted)]">{action.description}</p>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-semibold">
            Review Notes / Reason {action.requireNote ? "*" : "(Optional)"}
          </label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              action.requireNote
                ? "Explain verification decision or changes required (recorded in audit logs)..."
                : "Optional audit note..."
            }
            className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm outline-none focus:border-[#075BCC]"
          />
        </div>

        {error && <p className="mt-3 rounded-lg bg-[#D34E5B]/10 p-2.5 text-xs text-[#D34E5B]">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold text-[var(--mastry-text)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className={`rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60 ${btnStyle}`}
          >
            {busy ? "Recording..." : action.actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReviewActionModal({
  action,
  onClose,
}: {
  action: ReviewActionState | null;
  onClose: () => void;
}) {
  if (!action) return null;
  return <ReviewActionDialog key={action.title + action.actionLabel} action={action} onClose={onClose} />;
}
