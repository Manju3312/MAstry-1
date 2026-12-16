import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: {
    default: "MAstry™ — Learn · Skill · Apply · Get Hired",
    template: "%s | MAstry™",
  },
  description: "AI-powered Career, Recruitment, and Student Community Ecosystem for India.",
  openGraph: {
    title: "MAstry™ — Your Career Journey Starts With MAstry",
    description: "Discover verified opportunities, tailor your resume with AI, connect with ambitious students, and get hired.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
