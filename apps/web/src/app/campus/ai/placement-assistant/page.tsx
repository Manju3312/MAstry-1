"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="campus"
      title="Placement Assistant"
      subtitle="Placement drive coordination and eligibility support."
      context="placement-assistant"
      emptyHint="Plan placement drives, eligibility criteria and student outreach for your campus."
    />
  );
}
