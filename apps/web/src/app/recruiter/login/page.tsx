"use client";

import React, { Suspense } from "react";
import { RoleLoginForm } from "@/components/RoleLoginForm";

export default function RecruiterLoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12"><div className="h-96 animate-pulse rounded-3xl bg-white" /></div>}>
      <RoleLoginForm role="recruiter" />
    </Suspense>
  );
}
