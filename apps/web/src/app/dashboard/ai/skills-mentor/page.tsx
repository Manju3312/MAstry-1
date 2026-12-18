"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="student"
      title="Skills Mentor"
      subtitle="Skill-gap analysis and learning recommendations."
      context="skills-mentor"
      emptyHint="Share your skills and career goal — I'll map gaps and suggest what to learn next."
    />
  );
}
