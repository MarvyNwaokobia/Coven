"use client";

import AccountPicker from "@/components/accounts/AccountPicker";
import type { Account } from "@/lib/accounts";

/** Which account a payment comes out of. Only accounts that hold enough can be picked. */
export default function PayFrom({
  accounts,
  amount,
  value,
  onChange,
  label = "Pay from",
  compact,
}: {
  accounts: Account[];
  amount: number;
  value: string;
  onChange: (id: string) => void;
  label?: string;
  compact?: boolean;
}) {
  if (accounts.length === 0) return null;
  return (
    <AccountPicker
      label={label}
      value={value}
      onChange={onChange}
      compact={compact}
      options={[
        { id: "", name: "Main" },
        ...accounts.map((a) => ({ id: a.id, name: a.name, balance: a.balance, disabled: a.balance < amount })),
      ]}
    />
  );
}
