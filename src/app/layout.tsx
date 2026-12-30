import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Kubernetes Commands, Visualized",
  description:
    "A friendly, visual guide to common kubectl commands. Watch what happens inside a Kubernetes cluster when each command runs.",
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    type: "website",
    title: "Kubernetes Commands, Visualized",
    description:
      "Type a kubectl command and watch the API server, scheduler, kubelets, and pods respond. A calm visual guide from @PrashanthOps.",
    images: [
      {
        url: "/og.jpg",
        type: "image/jpeg",
        width: 1200,
        height: 630,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kubernetes Commands, Visualized",
    description:
      "Type a kubectl command and watch the API server, scheduler, kubelets, and pods respond. A calm visual guide from @PrashanthOps.",
    images: ["/og.jpg"],
    site: "@PrashanthOps",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4f7f8",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
