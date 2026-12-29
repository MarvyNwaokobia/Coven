"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import ContactButtons from "@/components/ContactButtons";
import HelpChat from "@/components/HelpChat";
import { Button, Card } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { NETWORK_LABEL } from "@/lib/network";

export default function HelpPage() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<string | null>(null);
  const [debugCopied, setDebugCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    api<{ walletAddress: string | null }>("/api/circle/status")
      .then(({ walletAddress }) => setWallet(walletAddress))
      .catch(() => {});
  }, [user]);

  // What a bug report needs, without anything private (no email, phone or PIN).
  async function copyDebugInfo() {
    const commit = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
    const info = [
      "Coven debug info",
      `Network: ${NETWORK_LABEL}`,
      `User: @${user?.username ?? "unknown"}`,
      `Wallet: ${wallet ?? "none"}`,
      ...(commit ? [`Version: ${commit}`] : []),
      `Browser: ${navigator.userAgent}`,
      `Time: ${new Date().toISOString()}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(info);
      setDebugCopied(true);
      setTimeout(() => setDebugCopied(false), 1800);
    } catch {
      /* clipboard blocked: nothing to copy to */
    }
  }

  return (
    <AppShell title="Help" back wide>
      {/* One column on a phone. On a wide screen the chat sits left, with topics and people beside it. */}
      <div className="mx-auto max-w-xl space-y-5 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-6 lg:space-y-0">
        <HelpChat />

        <div className="space-y-5 lg:col-start-2 lg:row-start-2">
          <Card className="space-y-3">
            <div>
              <p className="text-sm font-bold text-ink">Reach a person</p>
              <p className="text-xs text-ink-mute">
                Copy your debug info and paste it into your message, with what you did, what you expected and what
                happened. It has no email, phone or PIN.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={copyDebugInfo}>
                {debugCopied ? "Debug info copied" : "Copy debug info"}
              </Button>
              <ContactButtons />
            </div>
          </Card>
          <p className="px-1 text-xs leading-relaxed text-ink-mute">
            Never share your PIN, even with someone who says they work at Coven. See also our{" "}
            <Link href="/terms" className="font-semibold text-accent hover:underline">
              terms and privacy
            </Link>
            .
          </p>
        </div>
      </div>
    </AppShell>
  );
}
