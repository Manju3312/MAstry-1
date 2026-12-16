"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [err, setErr] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await apiFetch("/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, code, new_password: newPassword }),
      });
      router.replace("/login");
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Reset Password</h1>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Reset code" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        {err && <p className="text-xs text-[#D34E5B]">{err}</p>}
        <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white">Update Password</button>
      </form>
    </div>
  );
}
