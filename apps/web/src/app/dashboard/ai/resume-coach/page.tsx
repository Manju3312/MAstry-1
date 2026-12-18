"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="student"
      title="Resume Coach"
      subtitle="AI-powered resume review and improvement for students."
      context="resume-coach"
      emptyHint="Paste your resume or tell me the job you're targeting — I'll suggest concrete improvements."
    />
  );
}
