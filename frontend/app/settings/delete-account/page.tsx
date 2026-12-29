"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, Card, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { signOut, useAuth } from "@/lib/useAuth";
import type { Blocker } from "@/lib/server/delete-account";

const REMOVED = [
  "Your name, email, picture, phone and profile details",
  "Your accounts, limits, categories, cash entries and scheduled payments",
  "Saved bank accounts and alerts",
  "Your sign-in: you cannot get back into this account",
];
const KEPT = [
  "Payments, so the other person's history stays right. Your name is taken off them",
  "Records the law requires us to keep",
  "Everything on the blockchain, which nobody can erase",
  "A scrambled copy of your username, so nobody else can take it",
];

export default function DeleteAccountPage() {
  const { user } = useAuth();
  const [check, setCheck] = useState<{ available: boolean; blockers: Blocker[] } | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!user) return;
    setError("");
    api<{ available: boolean; blockers: Blocker[] }>("/api/account/delete")
      .then(setCheck)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not check your account"));
  }, [user]);
  useEffect(load, [load]);

  const ready = check?.available && check.blockers.length === 0;
  const matches = Boolean(user) && typed.trim().replace(/^@/, "").toLowerCase() === user!.username.toLowerCase();

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api("/api/account/delete", { json: { username: typed } });
      await signOut("global");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete your account");
      setBusy(false);
      load();
    }
  }

  return (
    <AppShell title="Delete account" back>
      <div className="mx-auto max-w-lg space-y-4">
        {error && <Alert>{error}</Alert>}
        {!check ? (
          !error && <PageLoader />
        ) : (
          <>
            <Card className="space-y-3 p-5">
              <p className="text-sm font-bold text-ink">1. Empty your account</p>
              {check.blockers.length === 0 ? (
                <p className="text-sm font-semibold text-pos">✓ Nothing is left to move or settle.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {check.blockers.map((b) => (
                    <li key={b.what} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ink">{b.what}</span>
                        <span className="block text-xs text-ink-mute">{b.how}</span>
                      </span>
                      <Link href={b.href} className="flex min-h-10 shrink-0 items-center rounded-full border border-line-strong px-4 text-xs font-bold text-accent">
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3 p-5">
              <p className="text-sm font-bold text-ink">2. Know what happens</p>
              {([["Deleted", REMOVED], ["Kept", KEPT]] as const).map(([title, list]) => (
                <div key={title}>
                  <p className="text-xs font-bold text-ink-soft">{title}</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                    {list.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="text-xs text-ink-mute">Money sent to your old wallet address after this cannot be reached.</p>
            </Card>

            <Card className="space-y-3 p-5">
              <p className="text-sm font-bold text-ink">3. Confirm</p>
              {!check.available ? (
                <p className="text-sm text-ink-soft">Deleting from the app is not switched on yet. Email kobialtd@gmail.com and we will do it for you.</p>
              ) : (
                <>
                  <Input
                    label={user ? `Type ${user.username} to confirm` : "Type your username"}
                    value={typed}
                    data-pad="search"
                    autoCapitalize="none"
                    autoCorrect="off"
                    disabled={!ready || busy}
                    onChange={(e) => setTyped(e.target.value)}
                  />
                  <Button variant="danger" size="lg" fullWidth loading={busy} disabled={!ready || !matches} onClick={remove}>
                    Delete my account for good
                  </Button>
                </>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
