import type { Metadata } from "next";
import "./globals.css";
import { ConsoleProvider } from "./components/ConsoleProvider";

export const metadata: Metadata = {
  title: "VERITAS Console — Digital Evidence Forensic Workstation",
  description: "VERITAS digital evidence forensic workstation for authorized law enforcement and supervision.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="32x32" href="/icon.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body>
        <ConsoleProvider>{children}</ConsoleProvider>
      </body>
    </html>
  );
}
