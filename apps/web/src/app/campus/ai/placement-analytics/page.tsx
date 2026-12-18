"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="campus"
      title="Placement Analytics"
      subtitle="Placement reports with cohort definitions and privacy safeguards."
      context="placement-analytics"
      emptyHint="Generate placement reports — offers vs confirmed placements, with small-cohort protection."
    />
  );
}
