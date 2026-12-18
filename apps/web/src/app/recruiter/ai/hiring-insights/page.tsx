"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="recruiter"
      title="Hiring Insights"
      subtitle="Pipeline analytics and recruitment performance."
      context="hiring-insights"
      emptyHint="Ask about your hiring funnel — I'll analyze live pipeline data for your organization."
    />
  );
}
