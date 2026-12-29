"use client";

import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import SearchPicker from "@/components/SearchPicker";
import { Chip } from "@/components/Sheet";
import { Alert, Avatar, Button, Card, Input, Spinner } from "@/components/ui";
import { CameraIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { DISPLAY_CURRENCIES } from "@/lib/currency";
import { EMPTY_DETAILS, GENDERS, INCOME_SOURCES, type ProfileDetails } from "@/lib/profile";
import { useAuth } from "@/lib/useAuth";

const COUNTRIES = (() => {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  return DISPLAY_CURRENCIES.flatMap((c) => c.countries)
    .map((code) => names.of(code) ?? code)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ value: name, label: name }));
})();

export default function ProfileSettingsPage() {
  const { user, setUser } = useAuth();
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ProfileDetails>(EMPTY_DETAILS);
  const [salary, setSalary] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [available, setAvailable] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api<{ details: ProfileDetails | null }>("/api/profile")
      .then(({ details }) => {
        setAvailable(details !== null);
        setForm(details ?? EMPTY_DETAILS);
        setSalary(details?.salary ? String(details.salary) : "");
        setLoaded(true);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your profile"));
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    setDisplayName(user?.display_name ?? "");
    setBio(user?.bio ?? "");
    // Only when the person loads, so a later update does not wipe what is being typed.
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  function set<K extends keyof ProfileDetails>(key: K, value: ProfileDetails[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const reply = await api<{ displayName: string | null; bio: string | null }>("/api/profile", {
        method: "PUT",
        json: { ...form, salary, displayName, bio },
      });
      setUser((u) => (u ? { ...u, display_name: reply.displayName, bio: reply.bio } : u));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { avatarUrl } = await api<{ avatarUrl: string }>("/api/profile/avatar", { method: "POST", body: formData });
      setUser((u) => (u ? { ...u, avatar_url: avatarUrl } : u));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <AppShell title="Profile" subtitle="About you and your income" back>
      <form onSubmit={save} className="mx-auto max-w-xl space-y-5">
        <Card className="flex items-center gap-4 py-5">
          <div className="relative">
            <Avatar username={user?.username ?? "?"} avatarUrl={user?.avatar_url} size={64} />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarBusy}
              aria-label="Change profile picture"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-brand text-white ring-4 ring-surface transition-[background-color,translate,scale] duration-200 ease-out-soft hover:bg-brand-hover active:scale-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {avatarBusy ? <Spinner /> : <CameraIcon className="h-4 w-4" />}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xl font-extrabold tracking-tight text-ink">@{user?.username ?? "…"}</p>
            <p className="truncate text-xs font-semibold text-ink-mute">{user?.email ?? "Your Coven handle"}</p>
          </div>
        </Card>

        <Group title="What others see" note="Shown on your public profile.">
          <Input label="Name" value={displayName} maxLength={50} onChange={(e) => { setDisplayName(e.target.value); setSaved(false); }} />
          <Input label="About" value={bio} maxLength={160} placeholder="A line about you" onChange={(e) => { setBio(e.target.value); setSaved(false); }} />
        </Group>

        {!available ? (
          <Alert tone="info">Personal and income details are not switched on yet.</Alert>
        ) : (
          <>
            <Group title="Personal details" note="Only you can see these.">
              <Input label="Full name" value={form.fullName} maxLength={80} autoComplete="name" onChange={(e) => set("fullName", e.target.value)} />
              <Input label="Email (from your sign-in)" value={user?.email ?? ""} readOnly disabled />
              <Input label="Phone number" type="tel" value={form.phone} maxLength={20} autoComplete="tel" onChange={(e) => set("phone", e.target.value)} />
              <Choices label="Gender" choices={GENDERS} value={form.gender} onChange={(v) => set("gender", v)} />
              <SearchPicker label="Country" searchLabel="Search countries" value={form.country} onChange={(v) => set("country", v)} options={COUNTRIES} />
            </Group>

            <Group title="Work and income" note="Only you can see these.">
              <Choices label="Where your money comes from" choices={INCOME_SOURCES} value={form.incomeSource} onChange={(v) => set("incomeSource", v)} />
              <Input label="Job" value={form.jobTitle} maxLength={80} placeholder="e.g. Designer" onChange={(e) => set("jobTitle", e.target.value)} />
              <Input label="Employer or business" value={form.employer} maxLength={80} onChange={(e) => set("employer", e.target.value)} />
              <Input label="Salary each time it is paid (USDC)" inputMode="decimal" value={salary} placeholder="e.g. 500" onChange={(e) => { setSalary(e.target.value.replace(/[^0-9.]/g, "")); setSaved(false); }} />
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3">
                <input type="checkbox" checked={form.salaryOnly} onChange={(e) => set("salaryOnly", e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--color-accent)]" />
                <span>
                  <span className="block text-sm font-bold text-ink">Split only my salary into accounts</span>
                  <span className="block text-xs text-ink-soft">
                    Automatic accounts fill only when a payment of at least {salary ? `$${salary}` : "your salary"} arrives. Smaller ones stay in Main.
                  </span>
                </span>
              </label>
            </Group>
          </>
        )}

        {error && <Alert>{error}</Alert>}
        {saved && <Alert tone="pos">Saved.</Alert>}
        <Button type="submit" loading={saving} disabled={!loaded || !user} className="w-full">
          Save
        </Button>
      </form>
    </AppShell>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="text-sm font-bold text-ink">{title}</h2>
      <p className="mb-2 text-xs text-ink-mute">{note}</p>
      <Card className="space-y-4">{children}</Card>
    </section>
  );
}

function Choices({ label, choices, value, onChange }: { label: string; choices: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold text-ink-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <Chip key={c} on={value === c} onClick={() => onChange(value === c ? "" : c)}>
            {c}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}
