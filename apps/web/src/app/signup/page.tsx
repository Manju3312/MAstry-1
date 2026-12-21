"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RoleSignupForm } from "@/components/RoleSignupForm";

function SignupPageInner() {
  const searchParams = useSearchParams();
  // Recruiter signup is accessible only when typed directly via URL (/recruiter/signup or /signup?role=recruiter).
  // Plain /signup always displays Student registration only.
  const role = searchParams.get("role") === "recruiter" ? "recruiter" : "student";
  return <RoleSignupForm role={role} />;
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12"><div className="h-96 animate-pulse rounded-3xl bg-white" /></div>}>
      <SignupPageInner />
    </Suspense>
  );
}
