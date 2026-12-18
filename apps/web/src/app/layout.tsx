import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthContext";
import { PlatformShell } from "@/components/PlatformShell";

const plusJakarta = Plus_Jakarta_Sans({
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
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body>
        <AuthProvider>
          <PlatformShell>{children}</PlatformShell>
        </AuthProvider>
      </body>
    </html>
  );
}
