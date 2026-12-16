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

export function isPersonalEmailDomain(email: string): boolean {
  const parts = email.toLowerCase().trim().split("@");
  if (parts.length !== 2) return false;
  return PERSONAL_EMAIL_DOMAINS.has(parts[1]);
}

export function validateRoleEmail(email: string, accountType: string): string | null {
  if (
    (accountType === "recruiter" || accountType === "employer" || accountType === "institution") &&
    isPersonalEmailDomain(email)
  ) {
    return "Recruiter, Employer, and Institution accounts require an official organization or college/school email domain (personal webmail like @gmail.com is not allowed). Students can use any email.";
  }
  return null;
}
