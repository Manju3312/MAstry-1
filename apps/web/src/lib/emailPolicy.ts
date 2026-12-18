export const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "ymail.com",
  "rocketmail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "rediffmail.com",
  "aol.com",
  "zoho.com",
  "gmx.com",
  "mail.com",
  "yandex.com",
  "tutanota.com",
  "fastmail.com",
]);

export function getEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 ? parts[1] : "";
}

export function isPersonalEmailDomain(email: string): boolean {
  const domain = getEmailDomain(email);
  return domain.length > 0 && PERSONAL_EMAIL_DOMAINS.has(domain);
}

export type LoginRole = "student" | "recruiter";

export function validateEmailForRole(email: string, role: LoginRole): string | null {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@") || !trimmed.split("@")[1]?.includes(".")) {
    return "Enter a valid email address.";
  }
  if (role === "recruiter" && isPersonalEmailDomain(trimmed)) {
    return "Recruiters must use an official work or company domain email (personal webmail like @gmail.com or @yahoo.com is not allowed).";
  }
  return null;
}
