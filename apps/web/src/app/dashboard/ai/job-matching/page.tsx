"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="student"
      title="Job Matching"
      subtitle="Personalized job recommendations with match explanations."
      context="job-matching"
      emptyHint="Tell me your skills and preferences — I'll find and explain matching opportunities."
    />
  );
}
