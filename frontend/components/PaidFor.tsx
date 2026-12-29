"use client";

import CategoryChips from "@/components/CategoryChips";
import { categoryFromNote } from "@/lib/categories";
import { api } from "@/lib/api-client";

/** What a request or split share is for. Until a chip is tapped, its note suggests one. */
export function chosenCategory(picked: string | null | undefined, note: string | null | undefined) {
  return picked === undefined ? categoryFromNote(note ?? "") : picked;
}

/** Only a label: if it does not save, it can be chosen later from Your month. */
export async function saveCategory(paymentId: string | undefined, category: string | null, detail?: string) {
  if (paymentId && category) await api("/api/categories", { method: "PUT", json: { ref: paymentId, category, detail } }).catch(() => {});
}

export default function PaidFor({
  value,
  onChange,
  detail,
  onDetail,
}: {
  value: string | null;
  onChange: (category: string | null) => void;
  detail: string;
  onDetail: (detail: string) => void;
}) {
  return (
    <div className="w-full min-w-0 space-y-1.5">
      <p className="text-xs font-semibold text-ink-soft">
        What is it for? <span className="font-normal text-ink-mute">Optional</span>
      </p>
      <div className="min-w-0 [&>div]:mx-0 [&>div]:px-0">
        <CategoryChips row value={value} onChange={onChange} detail={detail} onDetail={onDetail} />
      </div>
    </div>
  );
}
