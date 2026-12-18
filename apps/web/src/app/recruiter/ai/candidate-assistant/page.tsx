"use client";

import { AssistantChat } from "@/components/ai/AssistantChat";

export default function Page() {
  return (
    <AssistantChat
      area="recruiter"
      title="Candidate Assistant"
      subtitle="Evidence-based candidate summaries and comparisons."
      context="candidate-assistant"
      emptyHint="Ask about candidates in your pipeline — I'll summarize authorized application data."
    />
  );
}
