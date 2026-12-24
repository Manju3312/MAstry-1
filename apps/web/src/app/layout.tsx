import type { Metadata } from "next";
import { JetBrains_Mono, Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthContext";
import { PlatformShell } from "@/components/PlatformShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MAstry™ — Learn · Skill · Apply · Get Hired",
  description:
    "Verified career and recruitment launchpad for Students and Recruiters, powered by one unified MAstry AI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} data-scroll-behavior="smooth">
      <body className="font-sans">
        <AuthProvider>
          <PlatformShell>{children}</PlatformShell>
        </AuthProvider>
      </body>
    </html>
  );
}
