import { DISPLAY_CURRENCIES } from "./currency";
import { AUTO } from "./useCurrency";

/** What a balance can be shown in: USDC itself, the currency where you are, or any other. */
export function currencyOptions(detected: string) {
  return [
    { value: "USDC", label: "USDC", detail: "USD Coin, what your wallet actually holds" },
    { value: AUTO, label: `Auto · ${detected}`, detail: "Follows where you are" },
    ...DISPLAY_CURRENCIES.filter((c) => c.code !== "USD").map((c) => ({ value: c.code, label: c.name, detail: c.code })),
    { value: "USD", label: "US Dollar", detail: "USD" },
  ];
}
