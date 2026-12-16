export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("mastry_token");
}

export function setSessionToken(token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("mastry_token", token);
  document.cookie = `sb-access-token=${encodeURIComponent(token)}; path=/; max-age=43200; SameSite=Lax`;
}

export function clearSessionToken() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("mastry_token");
  document.cookie = "sb-access-token=; path=/; max-age=0; SameSite=Lax";
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function normalizeApiPath(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (clean.startsWith("/api/") || clean === "/health" || clean === "/") return clean;
  return `/api/v1${clean}`;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const target = normalizeApiPath(path);
  const url = target.startsWith("http") ? target : `${API_BASE}${target}`;
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    if (
      res.status === 401 &&
      typeof window !== "undefined" &&
      !target.includes("/auth/login") &&
      !target.includes("/auth/signup") &&
      !target.includes("/auth/forgot-password") &&
      !target.includes("/auth/reset-password")
    ) {
      clearSessionToken();
      if (!window.location.pathname.startsWith("/login") && !window.location.pathname.startsWith("/signup")) {
        window.location.replace("/login");
      }
    }
    throw new ApiError(res.status, err?.detail || err?.message || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
