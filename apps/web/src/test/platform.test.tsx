import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { BrandLogo } from "@/components/BrandLogo";
import { Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { ApiError, apiFetch, normalizeApiPath, clearSessionToken, getToken, setSessionToken } from "@/lib/api";

describe("MAstry Design System & UI Primitives", () => {
  it("renders the official MAstry brand logo and tagline", () => {
    render(<BrandLogo />);
    expect(screen.getByText(/MAstry/)).toBeInTheDocument();
    expect(screen.getByText("LEARN • SKILL • APPLY • GET HIRED")).toBeInTheDocument();
  });

  it("renders compact brand logo without text label", () => {
    render(<BrandLogo compact />);
    expect(screen.queryByText("LEARN • SKILL • APPLY • GET HIRED")).not.toBeInTheDocument();
  });

  it("formats status badges cleanly", () => {
    render(<StatusBadge status="awaiting_approval" />);
    expect(screen.getByText("awaiting approval")).toBeInTheDocument();
  });

  it("renders EmptyState, Card, and LoadingBlock", () => {
    render(
      <Card>
        <EmptyState title="No Applications" description="Run AI Career Agent to apply." />
        <LoadingBlock label="Fetching jobs..." />
      </Card>
    );
    expect(screen.getByText("No Applications")).toBeInTheDocument();
    expect(screen.getByText("Run AI Career Agent to apply.")).toBeInTheDocument();
    expect(screen.getByText("Fetching jobs...")).toBeInTheDocument();
  });
});

describe("API Client & Session Utilities", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("normalizes both prefixed and short API v1 paths", () => {
    expect(normalizeApiPath("/api/v1/auth/login")).toBe("/api/v1/auth/login");
    expect(normalizeApiPath("/applications")).toBe("/api/v1/applications");
    expect(normalizeApiPath("recruiter/jobs")).toBe("/api/v1/recruiter/jobs");
    expect(normalizeApiPath("/health")).toBe("/health");
    expect(normalizeApiPath("https://api.mastry.in/api/v1/jobs")).toBe("https://api.mastry.in/api/v1/jobs");
  });

  it("persists and clears session tokens cleanly", () => {
    expect(getToken()).toBeNull();
    setSessionToken("demo-jwt-token");
    expect(getToken()).toBe("demo-jwt-token");
    clearSessionToken();
    expect(getToken()).toBeNull();
  });

  it("clears expired token and throws ApiError(401) cleanly on unauthorized response", async () => {
    setSessionToken("stale-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "Authentication required. Please sign in." }),
      })
    );
    await expect(apiFetch("/api/v1/resumes")).rejects.toBeInstanceOf(ApiError);
    expect(getToken()).toBeNull();
  });
});
