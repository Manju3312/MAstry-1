"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="company_admin"
      title="Recruitment Insights"
      subtitle="Company-scoped hiring analytics and pipeline health."
      context="recruitment-insights"
      emptyHint="Explore your organization's hiring performance — volumes, conversion and bottlenecks."
    />
  );
}
