"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function AccessDeniedPage() {
  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D34E5B]/15 text-[#D34E5B]">
        <ShieldAlert size={24} />
      </div>
      <h1 className="text-xl font-extrabold tracking-tight">Access Denied</h1>
      <p className="text-sm text-[var(--mastry-muted)]">
        Your current active MAstry™ role does not include permission for this portal or resource. Role privileges are verified strictly on the server and granted only after admin approval.
      </p>
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <Link
          href="/dashboard"
          className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#031B4E]"
        >
          Go to Student Dashboard
        </Link>
        <Link
          href="/pending-approval"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold"
        >
          Check Pending Role Requests
        </Link>
        <Link
          href="/contact"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold"
        >
          Contact Support
        </Link>
      </div>
    </div>
  );
}
