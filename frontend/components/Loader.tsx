/**
 * Coven's rings, bobbing in turn. Everything that waits uses this: `mark` is the three-ring logo for a
 * card or a page, `row` is three small rings for inside buttons and beside text.
 */
export default function Loader({ variant = "mark", className = "" }: { variant?: "mark" | "row"; className?: string }) {
  const row = variant === "row";
  const rings = row
    ? [{ cx: 6, cy: 8 }, { cx: 20, cy: 8 }, { cx: 34, cy: 8 }]
    : [{ cx: 16, cy: 10 }, { cx: 22, cy: 21 }, { cx: 10, cy: 21 }];
  return (
    <span role="status" aria-label="Loading" className={`inline-flex shrink-0 items-center justify-center ${className}`}>
      <svg
        aria-hidden="true"
        viewBox={row ? "0 0 40 16" : "0 0 32 32"}
        fill="none"
        stroke="currentColor"
        strokeWidth={row ? 2.25 : 2.25}
        className={`overflow-visible ${row ? "h-4 w-10" : "h-11 w-11"}`}
      >
        {rings.map((r, i) => (
          <circle key={i} {...r} r={row ? 4.5 : 6} className="coven-bob" style={{ animationDelay: `${i * 140}ms` }} />
        ))}
      </svg>
    </span>
  );
}

/** A waiting area for a list or a whole page. */
export function PageLoader({ className = "py-12" }: { className?: string }) {
  return (
    <div className={`flex justify-center text-accent ${className}`}>
      <Loader />
    </div>
  );
}
