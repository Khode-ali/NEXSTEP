import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/vazirmatn";
import "./globals.css";

export const metadata: Metadata = {
  title: "NEXSTEP — Turn intentions into measurable progress",
  description: "An intelligent execution system that transforms ambitious goals into structured projects, meaningful deliverables, and measurable outcomes.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" data-theme="dark" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
