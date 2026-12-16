import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const routes = [
    "", "/about", "/how-it-works", "/features", "/ai-career-agent", "/jobs",
    "/opportunities", "/communities", "/for-employers", "/for-colleges",
    "/pricing", "/contact", "/faq", "/blog", "/resources", "/careers",
    "/privacy", "/terms", "/cookie-policy", "/community-guidelines", "/help",
  ];
  return routes.map((r) => ({ url: `${base}${r}`, lastModified: new Date() }));
}
