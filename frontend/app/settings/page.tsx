"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SignOutSheet from "@/components/SignOutSheet";
import AppShell from "@/components/AppShell";
import { SettingsGroup, SettingsRow } from "@/components/SettingsList";
import { Avatar, Card } from "@/components/ui";
import {
  BanknoteIcon,
  ChevronRightIcon,
  CreditCardIcon,
  GlobeIcon,
  LockIcon,
  LogoutIcon,
  NotificationBellIcon,
  ShieldIcon,
  UserGroupIcon,
} from "@/components/Icons";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useInstall } from "@/lib/useInstall";
import { useTheme } from "@/lib/useTheme";
import { NETWORK, NETWORK_LABEL } from "@/lib/network";

/** The Settings home: a short list of sections, each opening its own page. */
export default function SettingsPage() {
  const { user } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const { mode: installMode, install } = useInstall();
  const { preference: theme } = useTheme();
  const [team, setTeam] = useState<{ admin: boolean; open?: number } | null>(null);
  useEffect(() => {
    if (user) api<{ admin: boolean; open?: number }>("/api/admin").then(setTeam).catch(() => {});
  }, [user]);

  return (
    <AppShell title="Settings" subtitle="Your handle, wallet and payouts">
      <div className="mx-auto max-w-xl space-y-6">
        <Link href="/settings/profile" className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <Card interactive className="flex items-center gap-4 py-4">
            <Avatar username={user?.username ?? "?"} avatarUrl={user?.avatar_url} size={56} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-extrabold tracking-tight text-ink">@{user?.username ?? "…"}</p>
              <p className="truncate text-xs font-semibold text-ink-mute">{user?.display_name || "View and edit your profile"}</p>
            </div>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-ink-mute" />
          </Card>
        </Link>

        <SettingsGroup title="Money">
          <SettingsRow href="/settings/wallet" icon={<LockIcon className="h-4 w-4" />} label="Wallet and PIN" hint="Your address, change or reset your PIN" />
          {NETWORK === "testnet" && (
            <SettingsRow href="/settings/network" icon={<CreditCardIcon className="h-4 w-4" />} label="Free test USDC" hint="Get it from Circle and see your testnet progress" />
          )}
          <SettingsRow href="/settings/currency" icon={<GlobeIcon className="h-4 w-4" />} label="Balance and currency" hint="See your balance and choose what it is shown in" />
          <SettingsRow href="/settings/business" icon={<BanknoteIcon className="h-4 w-4" />} label="Sell with Coven" hint="Say what you sell and see your sales" />
          <SettingsRow href="/settings/cashout" icon={<BanknoteIcon className="h-4 w-4" />} label="Cash out" hint="Bank accounts for payouts" />
        </SettingsGroup>

        <SettingsGroup title="App">
          {installMode !== "installed" && (
            <SettingsRow
              icon={<DownloadGlyph />}
              label="Install Coven"
              hint="Open it like an app and get payment alerts"
              {...(installMode === "prompt" ? { onClick: install } : { href: "/settings/install" })}
            />
          )}
          <SettingsRow
            href="/settings/appearance"
            icon={<SunMoonGlyph />}
            label="Appearance"
            hint={{ system: "System (matches your device)", light: "Light", dark: "Blue", green: "Green and gold", black: "Black and champagne", pink: "Pink" }[theme]}
          />
          <SettingsRow href="/settings/notifications" icon={<NotificationBellIcon className="h-4 w-4" />} label="Notifications" hint="Get alerts on this device" />
          {NETWORK !== "testnet" && (
            <SettingsRow href="/settings/network" icon={<GlobeIcon className="h-4 w-4" />} label="Network" hint={NETWORK_LABEL} />
          )}
          <SettingsRow href="/settings/invite" icon={<UserGroupIcon className="h-4 w-4" />} label="Invite friends" hint="Share your link so friends can pay you" />
        </SettingsGroup>

        <SettingsGroup title="Privacy">
          <SettingsRow href="/settings/blocked" icon={<ShieldIcon className="h-4 w-4" />} label="Blocked people" hint="Unblock someone here" />
        </SettingsGroup>

        {team?.admin && (
          <SettingsGroup title="Coven team">
            <SettingsRow href="/admin/reports" icon={<ShieldIcon className="h-4 w-4" />} label="Reports" hint={team.open ? `${team.open} to check` : "Nothing new"} />
          </SettingsGroup>
        )}

        <SettingsGroup title="Support and legal">
          <SettingsRow href="/settings/help" icon={<CreditCardIcon className="h-4 w-4" />} label="Help and bug reports" hint="Contact us, copy debug info" />
          <SettingsRow href="/terms" icon={<ShieldIcon className="h-4 w-4" />} label="Terms and privacy" hint="How Coven works and what we keep" />
        </SettingsGroup>

        <SettingsGroup title="Session" tone="danger">
          <SettingsRow tone="danger" icon={<LogoutIcon className="h-4 w-4" />} label="Sign out" hint="You can sign back in with Google" onClick={() => setLeaving(true)} />
          <SettingsRow tone="danger" href="/settings/delete-account" icon={<ShieldIcon className="h-4 w-4" />} label="Delete account" hint="Remove your account for good" />
        </SettingsGroup>
      </div>
      {leaving && <SignOutSheet onClose={() => setLeaving(false)} />}
    </AppShell>
  );
}

function DownloadGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" />
    </svg>
  );
}

function SunMoonGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}
