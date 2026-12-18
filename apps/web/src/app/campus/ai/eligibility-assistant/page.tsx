"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="campus"
      title="Eligibility Assistant"
      subtitle="Eligibility criteria definition and checks."
      context="eligibility-assistant"
      emptyHint="Define or check eligibility rules — CGPA, department, graduation year, opt-in status."
    />
  );
}
