/** Where a payment has got to, so the wait after the PIN is not a blank one. */
export default function PaymentSteps({ confirming }: { confirming: boolean }) {
  const steps = ["Enter your PIN", "Confirming on Arc", "Arrived"];
  const at = confirming ? 1 : 0;
  return (
    <ol aria-label="Payment status" className="space-y-2.5 rounded-2xl bg-surface-2 p-4">
      {steps.map((label, i) => (
        <li key={label} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-3 text-sm ${i > at ? "text-ink-mute" : "font-bold text-ink"}`}>
          <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${i < at ? "bg-pos text-white" : i === at ? "animate-pulse bg-brand text-white" : "border border-line-strong"}`}>
            {i < at ? "✓" : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}
