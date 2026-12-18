"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="student"
      title="Career Roadmap"
      subtitle="Phased career plans with milestones and timelines."
      context="career-roadmap"
      emptyHint="Describe your degree and goal — I'll build a step-by-step roadmap."
    />
  );
}
