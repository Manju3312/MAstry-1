"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="recruiter"
      title="Interview Planner"
      subtitle="Structured interview plans and question sets."
      context="interview-planner"
      emptyHint="Describe the role and level — I'll design interview rounds, questions and criteria."
    />
  );
}
