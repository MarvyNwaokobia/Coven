"use client";

import { ComponentProps, useState } from "react";
import { Input } from "@/components/ui";
import { useTouch } from "@/lib/useTouch";

/** A note that, on a phone, takes one line until asked for, leaving room for the number pad. */
export default function OptionalNote(props: ComponentProps<typeof Input> & { value: string }) {
  const touch = useTouch();
  const [open, setOpen] = useState(false);
  if (touch && !open && !props.value) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mx-auto block min-h-9 cursor-pointer rounded-full px-4 text-sm font-bold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        + Add a note
      </button>
    );
  }
  return <Input {...props} autoFocus={open} />;
}
