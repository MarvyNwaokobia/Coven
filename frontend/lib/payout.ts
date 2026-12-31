/**
 * Paying out to a bank or mobile money. No real provider is connected: `pretendProvider` answers for
 * one so the screens can be tried. A real one implements PayoutProvider.
 */

export type Method = "bank" | "momo";

export interface PayoutCountry {
  code: string;
  name: string;
  currency: string;
  symbol: string;
  methods: Method[];
  /** Banks to choose from. Empty where the account number names the bank, or it is typed. */
  banks: string[];
  networks: string[];
}

export const PAYOUT_COUNTRIES: PayoutCountry[] = [
  { code: "NG", name: "Nigeria", currency: "NGN", symbol: "₦", methods: ["bank"], networks: [], banks: ["Access Bank", "Fidelity Bank", "First Bank", "GTBank", "Kuda", "Moniepoint", "OPay", "Stanbic IBTC", "Sterling Bank", "UBA", "Union Bank", "Wema Bank", "Zenith Bank"] },
  { code: "GH", name: "Ghana", currency: "GHS", symbol: "₵", methods: ["momo", "bank"], networks: ["MTN", "Telecel", "AirtelTigo"], banks: ["Absa", "CalBank", "Ecobank", "Fidelity Bank", "GCB Bank", "Stanbic Bank", "Zenith Bank"] },
  { code: "KE", name: "Kenya", currency: "KES", symbol: "KSh ", methods: ["momo", "bank"], networks: ["M-Pesa", "Airtel Money"], banks: ["Absa", "Co-operative Bank", "Equity Bank", "KCB", "NCBA", "Stanbic Bank"] },
  { code: "GB", name: "United Kingdom", currency: "GBP", symbol: "£", methods: ["bank"], networks: [], banks: [] },
  { code: "QA", name: "Qatar", currency: "QAR", symbol: "QAR ", methods: ["bank"], networks: [], banks: [] },
];

export const payoutCountry = (code: string) => PAYOUT_COUNTRIES.find((c) => c.code === code) ?? PAYOUT_COUNTRIES[0];

export const PURPOSES = ["Family or friends", "Goods", "Rent or bills", "Work", "Other"];

export interface Recipient {
  country: string;
  method: Method;
  /** The bank or mobile network. Empty for a Qatar IBAN and a UK sort code. */
  institution: string;
  /** Account number, phone number or IBAN. */
  number: string;
  /** UK only. */
  sortCode: string;
  name: string;
}

export const emptyRecipient = (country = "NG"): Recipient => ({ country, method: payoutCountry(country).methods[0], institution: "", number: "", sortCode: "", name: "" });

const digits = (s: string) => s.replace(/\D/g, "");

/** Why these details cannot be used, or null when they can. Only their shape is checked, not the owner. */
export function recipientError(r: Recipient): string | null {
  const country = payoutCountry(r.country);
  const number = r.number.replace(/\s/g, "").toUpperCase();
  if ((r.method === "momo" || country.banks.length > 0) && !r.institution) return r.method === "momo" ? "Choose the mobile network" : "Choose the bank";
  if (r.method === "momo") {
    if (!/^\+?\d{9,13}$/.test(number)) return "Enter the mobile money number";
  } else if (r.country === "QA") {
    if (!/^QA\d{2}[A-Z]{4}[A-Z0-9]{21}$/.test(number)) return "Enter the 29-character IBAN, starting QA";
  } else if (r.country === "GB") {
    if (digits(r.sortCode).length !== 6) return "Enter the 6-digit sort code";
    if (!/^\d{8}$/.test(number)) return "Enter the 8-digit account number";
  } else if (r.country === "NG") {
    if (!/^\d{10}$/.test(number)) return "Enter the 10-digit account number";
  } else if (!/^\d{6,18}$/.test(number)) return "Enter the account number";
  return r.name.trim().length < 2 ? "Enter the name on the account" : null;
}

/** One line to know an account by, without showing the whole number. */
export function recipientLine(r: Recipient): string {
  const where = r.institution || (r.country === "QA" ? "IBAN" : `Sort code ${r.sortCode}`);
  return `${where} ···· ${r.number.replace(/\s/g, "").slice(-4)}`;
}

export const PAYOUT_FEE = 0.01;

export interface PayoutQuote {
  /** USDC leaving the wallet, fee included. */
  pay: number;
  fee: number;
  /** What arrives, in the local currency. */
  receive: number;
}

const up = (n: number) => Math.ceil(n * 100 - 1e-6) / 100;
const down = (n: number) => Math.floor(n * 100 + 1e-6) / 100;

/**
 * Typed in local currency, that exact figure arrives and the fee is added to what you pay. Typed in
 * USDC, that is what you pay and the fee comes out of it.
 */
export function quotePayout(amount: number, typedIn: "local" | "usdc", rate: number): PayoutQuote {
  const pay = typedIn === "usdc" ? down(amount) : up(amount / rate / (1 - PAYOUT_FEE));
  const fee = up(pay * PAYOUT_FEE);
  return { pay, fee, receive: typedIn === "local" ? amount : down((pay - fee) * rate) };
}

export interface PayoutProvider {
  send(quote: PayoutQuote, to: Recipient): Promise<{ reference: string }>;
}

/** Moves nothing. A number ending 0000 is refused, so the failure screen can be seen. */
export const pretendProvider: PayoutProvider = {
  async send(_quote, to) {
    await new Promise((done) => setTimeout(done, 900));
    if (to.number.replace(/\s/g, "").endsWith("0000")) throw new Error("The bank refused this account. Nothing was taken.");
    return { reference: `DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}` };
  },
};
