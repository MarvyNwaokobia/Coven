"use client";

/**
 * Where you are in a short flow: one bar per step, named underneath. A finished step can be tapped to
 * go back to it, when `onStep` is given.
 */
export default function Stepper({
  steps,
  current,
  onStep,
}: {
  steps: string[];
  current: number;
  onStep?: (index: number) => void;
}) {
  return (
    <ol className="flex gap-2" aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex-1" aria-current={active ? "step" : undefined}>
            <button
              type="button"
              disabled={!done || !onStep}
              onClick={() => onStep?.(i)}
              className="block w-full rounded-md py-1 text-left enabled:cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="block h-1 overflow-hidden rounded-full bg-surface-3">
                <span className={`block h-full rounded-full bg-accent transition-[width] duration-500 ease-out-soft ${done || active ? "w-full" : "w-0"}`} />
              </span>
              <span className={`mt-1.5 block text-xs font-bold transition-colors duration-300 ${active ? "text-ink" : done ? "text-accent" : "text-ink-mute"}`}>
                {label}
                {done && <span aria-hidden="true"> ✓</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
