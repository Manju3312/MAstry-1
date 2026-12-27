"use client";

import React, { Suspense } from "react";
import RecruiterHubPage from "@/components/RecruiterHubPage";

export default function RecruiterOpportunitiesRoutePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="h-64 animate-pulse rounded-2xl border border-[#E7E7F1] bg-white" />
        </div>
      }
    >
      <RecruiterHubPage routeTab="opportunities" />
    </Suspense>
  );
}
