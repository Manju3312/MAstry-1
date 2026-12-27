"use client";

import JobsListPage from "@/components/JobsListPage";

export default function RemoteJobsPage() {
  return (
    <JobsListPage
      defaultMode="remote"
      pageHeading="Remote Verified Roles"
      pageSubtitle="Work-from-anywhere positions from verified organizations"
    />
  );
}
