"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RoleLoginForm } from "@/components/RoleLoginForm";

function LoginPageInner() {
  const searchParams = useSearchParams();
  // Recruiter login is accessible only when typed directly via URL (/recruiter/login or /login?role=recruiter).
  // Plain /login always displays the Student login only.
  const role = searchParams.get("role") === "recruiter" ? "recruiter" : "student";
  return <RoleLoginForm role={role} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12"><div className="h-96 animate-pulse rounded-3xl bg-white" /></div>}>
      <LoginPageInner />
    </Suspense>
  );
}
