"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function ResumeUploadPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiFetch("/api/v1/resumes/upload", { method: "POST", body: fd });
      router.push("/dashboard/resume");
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell area="student" title="Upload Default Resume" subtitle="PDF, DOCX, or TXT up to 10 MB.">
      <Card className="max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <input type="file" required accept=".pdf,.docx,.txt" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full rounded-xl border border-dashed border-[var(--mastry-border)] p-6 text-sm" />
          {msg && <p className="text-xs text-[#D34E5B]">{msg}</p>}
          <button type="submit" disabled={busy} className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-bold text-white">
            {busy ? "Uploading & Parsing..." : "Upload Resume"}
          </button>
        </form>
      </Card>
    </WorkspaceShell>
  );
}
