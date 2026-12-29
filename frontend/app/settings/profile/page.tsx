"use client";

import { useTouch } from "@/lib/useTouch";
import { useCached } from "@/lib/useCached";
import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import SearchPicker from "@/components/SearchPicker";
import { Chip } from "@/components/Sheet";
import { Alert, Avatar, Button, Card, Input, Skeleton, Spinner } from "@/components/ui";
import { CameraIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { DISPLAY_CURRENCIES, detectCurrency, getCurrency } from "@/lib/currency";
import { DIAL_CODES, dialCodeOf, joinPhone, splitPhone } from "@/lib/dialCodes";
import { EMPTY_DETAILS, GENDERS, INCOME_SOURCES, missingRequired, type ProfileDetails } from "@/lib/profile";
import { useAuth } from "@/lib/useAuth";

const COUNTRIES = (() => {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  return DISPLAY_CURRENCIES.flatMap((c) => c.countries)
    .map((code) => names.of(code) ?? code)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ value: name, label: name }));
})();

const REGIONS = new Intl.DisplayNames(["en"], { type: "region" });
const DIAL_OPTIONS = DIAL_CODES.map((d) => ({ value: d.country, label: REGIONS.of(d.country) ?? d.country, detail: d.code })).sort(
  (a, b) => a.label.localeCompare(b.label)
);

/** Where to start the country code, before one has been chosen. */
function likelyCountry(): string {
  const code = detectCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.languages);
  return getCurrency(code)?.countries[0] ?? "NG";
}

export default function ProfileSettingsPage() {
  const { user, setUser } = useAuth();
  const touch = useTouch();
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
  const [editing, setEditing] = useState(false);
  const [dial, setDial] = useState("");
  const [number, setNumber] = useState("");
  // What was last saved, which is what the read-only view shows and Cancel goes back to.
  const [stored, setStored] = useState<ProfileDetails>(EMPTY_DETAILS);

  function fill(d: ProfileDetails) {
    setForm(d);
    setSalary(d.salary ? String(d.salary) : "");
    const phone = splitPhone(d.phone);
    setDial(phone.country || likelyCountry());
    setNumber(phone.number);
  }

  const [remembered, setRemembered] = useCached<{ details: ProfileDetails | null } | null>("profile", null);
  // Show what was there last time at once; the reply below replaces it.
  useEffect(() => {
    if (!remembered?.details || loaded) return;
    setStored(remembered.details);
    fill(remembered.details);
    setLoaded(true);
  }, [remembered]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api<{ details: ProfileDetails | null }>("/api/profile")
      .then(({ details }) => {
        setRemembered({ details });
        setAvailable(details !== null);
        const d = details ?? EMPTY_DETAILS;
        setStored(d);
        fill(d);
        // Someone who has not filled the necessary parts starts in the form.
        setEditing(details !== null && missingRequired(d).length > 0);
        setLoaded(true);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your profile"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      const reply = await api<{ details: ProfileDetails; displayName: string | null; bio: string | null }>("/api/profile", {
        method: "PUT",
        json: { ...form, phone: joinPhone(dial, number), salary, displayName, bio },
      });
      setUser((u) => (u ? { ...u, display_name: reply.displayName, bio: reply.bio } : u));
      setStored(reply.details);
      setRemembered({ details: reply.details });
      fill(reply.details);
      setEditing(false);
      setSaved(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  function edit() {
    setSaved(false);
    setEditing(true);
  }

  function cancel() {
    fill(stored);
    setDisplayName(user?.display_name ?? "");
    setBio(user?.bio ?? "");
    setError("");
    setEditing(false);
    window.scrollTo({ top: 0 });
  }

  // Nothing to edit privately until the table is there; the public fields still can be.
  const viewing = loaded && !editing;
  const complete = missingRequired(stored).length === 0;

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

        {saved && <Alert tone="pos">Saved.</Alert>}

        {!loaded ? (
          !error && <Skeleton className="h-64 w-full rounded-2xl" />
        ) : viewing ? (
          <>
            <Details
              title="What others see"
              rows={[
                ["Name", user?.display_name],
                ["About", user?.bio],
              ]}
            />
            {available ? (
              <>
                <Details
                  title="Personal details"
                  rows={[
                    ["Full name", stored.fullName],
                    ["Email", user?.email],
                    ["Phone number", stored.phone],
                    ["Country", stored.country],
                    ["Gender", stored.gender],
                  ]}
                />
                <Details
                  title="Work and income"
                  rows={[
                    ["Money comes from", stored.incomeSource],
                    ["Job", stored.jobTitle],
                    ["Employer or business", stored.employer],
                    ["Salary", stored.salary ? `$${stored.salary} USDC` : ""],
                    ["Split only my salary", stored.salaryOnly ? "On" : "Off"],
                  ]}
                />
              </>
            ) : (
              <Alert tone="info">Personal and income details are not switched on yet.</Alert>
            )}
            <Button type="button" onClick={edit} className="w-full">
              {complete || !available ? "Edit profile" : "Finish your profile"}
            </Button>
          </>
        ) : (
          <>
        <p className="text-xs text-ink-soft">
          Fields marked <span className="font-bold text-accent">required</span> are needed. Fill the optional ones now or later.
        </p>
        <Group title="What others see" note="Shown on your public profile. All optional.">
          <Input label="Name" autoCapitalize="words" value={displayName} maxLength={50} onChange={(e) => { setDisplayName(e.target.value); setSaved(false); }} />
          <Input label="About" value={bio} maxLength={160} placeholder="A line about you" onChange={(e) => { setBio(e.target.value); setSaved(false); }} />
        </Group>

        {!available ? (
          <Alert tone="info">Personal and income details are not switched on yet.</Alert>
        ) : (
          <>
            <Group title="Personal details" note="Only you can see these.">
              <Input label="Full name (required)" autoCapitalize="words" value={form.fullName} maxLength={80} autoComplete="name" onChange={(e) => set("fullName", e.target.value)} />
              <Input label="Email (from your sign-in)" value={user?.email ?? ""} readOnly disabled />
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-ink-soft">Phone number (required)</span>
                <div className="flex gap-2">
                  <SearchPicker
                    label="Country code"
                    searchLabel="Search country or code"
                    value={dial}
                    onChange={setDial}
                    options={DIAL_OPTIONS}
                    trigger={<>{dialCodeOf(dial) || "Code"} <span aria-hidden="true">▾</span></>}
                    triggerClassName="flex h-12 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-3 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                  <input
                    aria-label="Phone number"
                    type="tel"
                    inputMode={touch ? "none" : "numeric"}
                    data-pad={touch ? "digits" : undefined}
                    autoComplete="tel-national"
                    value={number}
                    maxLength={15}
                    placeholder="801 234 5678"
                    onChange={(e) => setNumber(e.target.value.replace(/[^0-9 ]/g, ""))}
                    className="h-12 min-w-0 flex-1 rounded-lg border border-line bg-surface px-4 text-base text-ink placeholder:text-ink-mute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                </div>
              </div>
              <Choices label="Gender (optional)" choices={GENDERS} value={form.gender} onChange={(v) => set("gender", v)} />
              <SearchPicker label="Country (required)" searchLabel="Search countries" value={form.country} onChange={(v) => set("country", v)} options={COUNTRIES} />
            </Group>

            <Group title="Work and income" note="Only you can see these.">
              <Choices label="Where your money comes from (optional)" choices={INCOME_SOURCES} value={form.incomeSource} onChange={(v) => set("incomeSource", v)} />
              <Input label="Job (optional)" value={form.jobTitle} maxLength={80} placeholder="e.g. Designer" onChange={(e) => set("jobTitle", e.target.value)} />
              <Input label="Employer or business (optional)" autoCapitalize="words" value={form.employer} maxLength={80} onChange={(e) => set("employer", e.target.value)} />
              <Input label="Salary each time it is paid, in USDC (optional)" inputMode="decimal" value={salary} placeholder="e.g. 500" onChange={(e) => { setSalary(e.target.value.replace(/[^0-9.]/g, "")); setSaved(false); }} />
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
        <div className="flex gap-2">
          {complete && (
            <Button type="button" variant="secondary" onClick={cancel} className="flex-1">
              Cancel
            </Button>
          )}
          <Button type="submit" loading={saving} disabled={!user} className="flex-1">
            Save
          </Button>
        </div>
          </>
        )}
        {(viewing || !loaded) && error && <Alert>{error}</Alert>}
      </form>
    </AppShell>
  );
}

function Details({ title, rows }: { title: string; rows: [string, string | null | undefined][] }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-sm font-bold text-ink">{title}</h2>
      <Card className="divide-y divide-line py-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-3">
            <span className="shrink-0 text-xs font-semibold text-ink-soft">{label}</span>
            <span className={`min-w-0 break-words text-right text-sm ${value ? "font-bold text-ink" : "text-ink-mute"}`}>{value || "Not added"}</span>
          </div>
        ))}
      </Card>
    </section>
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
