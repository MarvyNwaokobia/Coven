"use client";

import { useState } from "react";
import SearchPicker from "@/components/SearchPicker";
import { Chip } from "@/components/Sheet";
import { Alert, Button, Card, Input } from "@/components/ui";
import { emptyRecipient, PAYOUT_COUNTRIES, payoutCountry, recipientError, type Recipient } from "@/lib/payout";

/** Where the money should arrive. The fields follow the country and how it is received. */
export default function RecipientForm({ mine, onDone }: { mine: boolean; onDone: (r: Recipient) => void }) {
  const [r, setR] = useState<Recipient>(emptyRecipient());
  const [error, setError] = useState("");
  const country = payoutCountry(r.country);
  const set = (part: Partial<Recipient>) => {
    setR((now) => ({ ...now, ...part }));
    setError("");
  };
  const momo = r.method === "momo";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const wrong = recipientError(r);
        if (wrong) setError(wrong);
        else onDone({ ...r, name: r.name.trim() });
      }}
    >
      <Card className="space-y-3.5">
        <SearchPicker
          label="Country"
          searchLabel="Search countries"
          value={r.country}
          onChange={(code) => set(emptyRecipient(code))}
          options={PAYOUT_COUNTRIES.map((c) => ({ value: c.code, label: c.name, detail: c.currency }))}
        />
        {country.methods.length > 1 && (
          <div className="flex gap-2">
            {country.methods.map((m) => (
              <Chip key={m} on={r.method === m} onClick={() => set({ method: m, institution: "", number: "" })}>
                {m === "momo" ? "Mobile money" : "Bank account"}
              </Chip>
            ))}
          </div>
        )}
        {(momo || country.banks.length > 0) && (
          <SearchPicker
            key={`${r.country}-${r.method}`}
            label={momo ? "Network" : "Bank"}
            placeholder={momo ? "Select the network" : "Select the bank"}
            searchLabel={momo ? "Search networks" : "Search banks"}
            value={r.institution}
            onChange={(institution) => set({ institution })}
            options={(momo ? country.networks : country.banks).map((b) => ({ value: b, label: b }))}
          />
        )}
        {r.country === "GB" && (
          <Input label="Sort code" inputMode="numeric" autoComplete="off" placeholder="12-34-56" maxLength={8} value={r.sortCode} onChange={(e) => set({ sortCode: e.target.value.replace(/[^0-9-]/g, "") })} />
        )}
        <Input
          label={momo ? "Mobile money number" : r.country === "QA" ? "IBAN" : "Account number"}
          inputMode={r.country === "QA" ? "text" : "numeric"}
          autoCapitalize="characters"
          autoComplete="off"
          value={r.number}
          onChange={(e) => set({ number: e.target.value.replace(r.country === "QA" ? /[^a-zA-Z0-9 ]/g : /[^0-9+]/g, "") })}
        />
        <Input label={mine ? "Your name on the account" : "Name on their account"} autoCapitalize="words" autoComplete="off" value={r.name} onChange={(e) => set({ name: e.target.value })} />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" fullWidth>
          {mine ? "Save and continue" : "Continue"}
        </Button>
      </Card>
    </form>
  );
}
