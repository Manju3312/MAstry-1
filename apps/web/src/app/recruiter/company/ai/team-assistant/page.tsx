"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="company_admin"
      title="Team Assistant"
      subtitle="Team workflows and recruitment process guidance."
      context="team-assistant"
      emptyHint="Get help with team workflows, member management and process improvements."
    />
  );
}
