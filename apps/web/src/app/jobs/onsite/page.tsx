"use client";

import JobsListPage from "@/components/JobsListPage";

export default function OnsiteJobsPage() {
  return (
    <JobsListPage
      defaultMode="onsite"
      pageHeading="Onsite Verified Roles"
      pageSubtitle="In-office corporate positions from verified organizations"
    />
  );
}
