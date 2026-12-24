import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { validateEmailForRole } from "@/lib/emailPolicy";
import { AuthProvider } from "@/components/AuthContext";
import HomePage from "@/app/page";
import LoginPage from "@/app/login/page";
import RecruiterLoginPage from "@/app/recruiter/login/page";
import { AiMarkdown } from "@/components/AiMarkdown";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

vi.mock("@/lib/realtime", () => ({
  useRealtimeTopics: () => {},
  useSupabaseTableChanges: () => {},
}));

describe("MAstry redesigned platform invariants", () => {
  it("enforces professional email domains for recruiters while allowing any email for students", () => {
    expect(validateEmailForRole("student@gmail.com", "student")).toBeNull();
    expect(validateEmailForRole("hr@gmail.com", "recruiter")).toMatch(/professional|official work/i);
    expect(validateEmailForRole("hr@yahoo.co.in", "recruiter")).toMatch(/professional|official work/i);
    expect(validateEmailForRole("talent@acmecorp.in", "recruiter")).toBeNull();
  });

  it("renders the redesigned home page with student links only and no pricing or recruiter links", () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ verified_jobs: 4, verified_employers: 2, opportunities: 3, students: 12, items: [] }),
    }) as unknown as typeof fetch;

    render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>
    );

    expect(screen.getByText(/One unified AI/i)).toBeInTheDocument();
    expect(screen.queryByText(/pricing/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Sign in$/i })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: /^Join/i })).toHaveAttribute("href", "/signup");
    expect(screen.queryByRole("button", { name: /For Recruiters/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Post as Recruiter/i })).not.toBeInTheDocument();
  });

  it("shows student-only login at /login with no recruiter switcher or link", () => {
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    expect(screen.getByText(/Student Sign In/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create your student account/i })).toHaveAttribute("href", "/signup");
    expect(screen.queryByRole("button", { name: /^Recruiter$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Recruiter Access/i)).not.toBeInTheDocument();
  });

  it("serves recruiter login directly at /recruiter/login and warns on personal email", () => {
    render(
      <AuthProvider>
        <RecruiterLoginPage />
      </AuthProvider>
    );

    expect(screen.getByRole("heading", { name: /Sign in as Recruiter/i })).toBeInTheDocument();
    const emailInput = screen.getByPlaceholderText(/talent@company\.com/i);
    fireEvent.change(emailInput, { target: { value: "someone@gmail.com" } });

    expect(screen.getByText(/official work or company domain email/i)).toBeInTheDocument();
  });

  it("renders partial streaming markdown headings without infinite looping", () => {
    const trickySamples = [
      "### ",
      "## ",
      "# ",
      "Intro line\n### \nNext line",
      "#### Subheading\n> \n---\n- \n1. ",
      "```python\ndef f(x):\n    return x",
    ];
    for (const sample of trickySamples) {
      const { unmount } = render(<AiMarkdown content={sample} />);
      unmount();
    }
    render(<AiMarkdown content={"### Title\n#### Subheading\n**Bold** text"} />);
    expect(screen.getByText("Title")).toBeInTheDocument();
    expect(screen.getByText("Subheading")).toBeInTheDocument();
  });
});
