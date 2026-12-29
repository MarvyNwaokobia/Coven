const PATHS: Record<string, string> = {
  food: "M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-2 2-3 4.5-3 8h3v10",
  transport: "M5 17h14M6 17v2M18 17v2M5 17v-5l2-5h10l2 5v5M5 12h14M8 14.5h.01M16 14.5h.01",
  rent: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  bills: "M13 3 5 14h6l-1 7 8-11h-6l1-7z",
  shopping: "M6 8h12l1 12H5L6 8zM9 8V6a3 3 0 0 1 6 0v2",
  family: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 20a5.5 5.5 0 0 1 11 0M16 11a2.5 2.5 0 1 0 0-5M17 14.5a5 5 0 0 1 3.5 5.5",
  school: "M2 9l10-5 10 5-10 5L2 9zM6 11.5V16c3 2.5 9 2.5 12 0v-4.5M22 9v5",
  health: "M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.500C20 15.400 12 20 12 20z",
  business: "M4 8h16v12H4zM9 8V5h6v3M4 13h16",
  other: "M5 12h.01M12 12h.01M19 12h.01",
  none: "M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7M12 17h.01",
  account: "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V7zM4 7V6a2 2 0 0 1 2-2h10M16 13.5h.01",
};

export default function CategoryIcon({ id, className = "h-5 w-5" }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d={PATHS[id] ?? PATHS.other} />
    </svg>
  );
}
