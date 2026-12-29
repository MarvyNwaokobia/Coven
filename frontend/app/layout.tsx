import RefreshBoundary from "@/components/RefreshBoundary";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import SiteFooter from "@/components/SiteFooter";
import InstallCapture from "@/components/InstallCapture";
import UpdatePrompt from "@/components/UpdatePrompt";
import { THEME_INIT_SCRIPT } from "@/lib/useTheme";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Coven · Social USDC Payments on Arc",
  description:
    "Send USDC to anyone from any chain, cash out to any bank. Built around communities, not wallets.",
  manifest: "/manifest.json",
  applicationName: "Coven",
  appleWebApp: { capable: true, title: "Coven", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0a192f",
  width: "device-width",
  initialScale: 1,
  // Deliberately no maximumScale/userScalable: pinch-zoom must stay available.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${jetbrains.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <InstallCapture />
        <UpdatePrompt />
        <RefreshBoundary>{children}</RefreshBoundary>
        <SiteFooter />
      </body>
    </html>
  );
}
