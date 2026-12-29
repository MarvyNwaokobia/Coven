"use client";

import { useState } from "react";
import Sheet from "@/components/Sheet";
import { Button } from "@/components/ui";
import { signOut } from "@/lib/useAuth";

/** Asked before signing out, saying what it does and does not do. */
export default function SignOutSheet({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet label="Sign out" busy={busy} onClose={onClose}>
      <div className="space-y-4 p-5">
        <p className="text-base font-bold text-ink">Sign out of Coven?</p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
          <li>Your money and history stay in your account.</li>
          <li>Balances saved on this device are removed.</li>
          <li>You will need to sign in with Google again.</li>
        </ul>
        <div className="flex gap-2.5">
          <Button variant="secondary" size="lg" className="flex-1" disabled={busy} onClick={onClose}>
            Stay signed in
          </Button>
          <Button
            size="lg"
            className="flex-1"
            loading={busy}
            onClick={() => {
              setBusy(true);
              signOut().catch(() => setBusy(false));
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
