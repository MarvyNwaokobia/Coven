import RefreshBoundary from "@/components/RefreshBoundary";
import KeyboardAware from "@/components/KeyboardAware";
import NumberPad from "@/components/NumberPad";
import type { Metadata, Viewport } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import SiteFooter from "@/components/SiteFooter";
import InstallCapture from "@/components/InstallCapture";
import UpdatePrompt from "@/components/UpdatePrompt";
import { THEME_INIT_SCRIPT } from "@/lib/useTheme";

const sans = DM_Sans({
  variable: "--font-sans-app",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Coven · Your money and your people, in one place",
  description:
    "Send and request money by @username, split bills, save alone or together, and see where it all goes.",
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
  // Android shrinks the page for the keyboard; iPhone is handled by KeyboardAware.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${jetbrains.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <InstallCapture />
        <UpdatePrompt />
        <KeyboardAware />
        <NumberPad />
        <RefreshBoundary>{children}</RefreshBoundary>
        <SiteFooter />
      </body>
    </html>
  );
}
