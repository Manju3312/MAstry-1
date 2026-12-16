"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bot } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function DashboardJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<any>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    apiFetch(`/api/v1/jobs/${id}`).then(setJob).catch((e) => setMsg(e.message));
  }, [id]);

  async function applyNow() {
    try {
      await apiFetch(`/api/v1/applications/jobs/${job.id}/apply`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ consented: true }),
      });
      router.push("/dashboard/applications");
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  return (
    <WorkspaceShell area="student" title={job?.title || "Job Details"} subtitle={job?.company_name}>
      {!job ? <LoadingBlock label={msg || "Loading job..."} /> : (
        <Card className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold">{job.title}</h2>
              <p className="text-sm text-[var(--mastry-muted)]">{job.company_name} · {job.city || job.country} · {job.work_mode}</p>
            </div>
            <div className="flex gap-2">
              <Link href={`/dashboard/ai-agent?jobId=${job.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-[#075BCC] px-4 py-2 text-xs font-bold text-[#075BCC]">
                <Bot size={15} /> Tailor Resume with AI
              </Link>
              <button type="button" onClick={() => void applyNow()} className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white">Apply Now</button>
            </div>
          </div>
          {msg && <p className="text-xs text-[#D34E5B]">{msg}</p>}
          <p className="whitespace-pre-wrap text-sm text-[var(--mastry-muted)]">{job.description}</p>
        </Card>
      )}
    </WorkspaceShell>
  );
}
