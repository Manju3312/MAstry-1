"use client";

import React, { Suspense } from "react";
import { RoleSignupForm } from "@/components/RoleSignupForm";

export default function RecruiterSignupPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12"><div className="h-96 animate-pulse rounded-3xl bg-white" /></div>}>
      <RoleSignupForm role="recruiter" />
    </Suspense>
  );
}
