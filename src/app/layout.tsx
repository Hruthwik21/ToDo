import { Providers } from "@/components/Providers";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "ToDo",
  title: { default: "ToDo", template: "%s · ToDo" },
  description: "Daily-use todo app: calendar, reminders, AI planner, and progress.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "ToDo" },
};

export const viewport: Viewport = {
  themeColor: "#0e1016",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-ui="dark" suppressHydrationWarning>
      <body>{<Providers>{children}</Providers>}</body>
    </html>
  );
}
