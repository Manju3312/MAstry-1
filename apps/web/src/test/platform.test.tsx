import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { validateEmailForRole } from "@/lib/emailPolicy";
import { AuthProvider } from "@/components/AuthContext";
import HomePage from "@/app/page";
import LoginPage from "@/app/login/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

describe("MAstry redesigned platform invariants", () => {
  it("enforces professional email domains for recruiters while allowing any email for students", () => {
    expect(validateEmailForRole("student@gmail.com", "student")).toBeNull();
    expect(validateEmailForRole("hr@gmail.com", "recruiter")).toMatch(/professional|official work/i);
    expect(validateEmailForRole("hr@yahoo.co.in", "recruiter")).toMatch(/professional|official work/i);
    expect(validateEmailForRole("talent@acmecorp.in", "recruiter")).toBeNull();
  });

  it("renders the redesigned home page without any pricing page or pricing mention", () => {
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
    expect(screen.getByRole("button", { name: /For Students/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /For Recruiters/i })).toBeInTheDocument();
  });

  it("shows only two login roles (Student and Recruiter) and warns when a recruiter enters a personal email", () => {
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    expect(screen.getByRole("button", { name: /^Student$/i })).toBeInTheDocument();
    const recruiterBtn = screen.getByRole("button", { name: /^Recruiter$/i });
    expect(recruiterBtn).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Institution|Campus|College/i })).not.toBeInTheDocument();

    fireEvent.click(recruiterBtn);
    const emailInput = screen.getByPlaceholderText(/talent@company\.com/i);
    fireEvent.change(emailInput, { target: { value: "someone@gmail.com" } });

    expect(screen.getByText(/official work or company domain email/i)).toBeInTheDocument();
  });
});
