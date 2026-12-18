"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="recruiter"
      title="JD Assistant"
      subtitle="Draft and optimize job descriptions for your roles."
      context="job-description-assistant"
      emptyHint="Tell me the role and requirements — I'll draft a complete, inclusive job description."
    />
  );
}
