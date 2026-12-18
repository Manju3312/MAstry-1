"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="student"
      title="Interview Coach"
      subtitle="Mock interview practice with structured feedback."
      context="interview-coach"
      emptyHint="Start a mock interview — technical, HR or aptitude. I'll ask questions and evaluate your answers."
    />
  );
}
