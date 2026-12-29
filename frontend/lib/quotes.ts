import { NETWORK } from "@/lib/network";

/**
 * One money-management tip a day, for people with a salary, business owners, freelancers and anyone
 * looking after family. They follow common personal-finance guidance (save first, keep a cushion, plan
 * for irregular costs, keep business and personal money apart) and use Coven's accounts, goals and
 * circles where it helps. Keep each under 40 characters so it fits one line on a phone, mention only
 * things the app can do, and give no tax figures or promises of returns.
 */
export const MONEY_QUOTES = [
  // Saving first
  "Pay yourself first, then spend.",
  "Save a share of every payment.",
  "Start with 10%. Raise it later.",
  "Saving first beats saving leftovers.",
  "Got a raise? Raise your savings first.",
  "Automate saving, so you need no will.",
  // Budgeting
  "Give every dollar a job before payday.",
  "Cover needs, then savings, then wants.",
  "Try 50 needs, 30 wants, 20 savings.",
  "Plan the month before it starts.",
  "Set a limit for fun, then enjoy it.",
  "Budget with shares when pay changes.",
  "Wait a day before a big buy.",
  "A budget is permission, not punishment.",
  // Tracking
  "Track one week. You will be surprised.",
  "Small daily spends add up monthly.",
  "Review your history every week.",
  "Cancel what you pay for and never use.",
  "Know what comes in and what goes out.",
  "Check your statement every month.",
  // Emergencies
  "Build one month of costs, then three.",
  "Emergency money is not holiday money.",
  "Refill Emergency after you use it.",
  "A cushion turns a crisis into a task.",
  // Planning ahead
  "Save monthly for yearly bills.",
  "December comes every year. Start now.",
  "School fees are easier in small parts.",
  "Rent has a date. Fill it early.",
  "A goal needs an amount and a date.",
  "Split a big goal into weekly steps.",
  // Working people
  "Payday: sort your money before spending.",
  "Live on last month's pay if you can.",
  "A side income? Give it its own job.",
  // Business owners and freelancers
  "Keep business money apart from yours.",
  "Pay yourself a set wage from sales.",
  "Sales are not profit. Count the costs.",
  "Set tax money aside as you earn.",
  "Good months must cover slow months.",
  "Budget on your leanest month.",
  "Keep a business cushion for slow weeks.",
  "Note what every business payment is for.",
  "Chase what you are owed, politely.",
  // Debt
  "Pay the costliest debt first.",
  "Borrow only with a plan to repay.",
  "Never borrow to impress anyone.",
  // Family, friends and circles
  "Help family from a plan, not panic.",
  "It is fine to say: not this month.",
  "Agree the split before the bill comes.",
  "Saving in a circle keeps you honest.",
  "Settle shared bills quickly.",
  // Safety and growth
  "Never share your PIN with anyone.",
  "Too good to be true? Keep your money.",
  "Learn before you invest.",
  "Do not keep all your eggs in one basket.",
  "Your skills are an asset. Grow them.",
  "Wealth is what you keep, not earn.",
  "Compare yourself with last month only.",
];

/** Tips about Lock and Target, shown only where those are switched on. */
export const SAVINGS_QUOTES = [
  "Lock the rent before it wanders.",
  "Lock only what you can wait for.",
  "Money you cannot touch can grow up.",
  "Watch your target bar climb.",
  "Halfway to a target? Keep going.",
  "Turn a wish into a target.",
  "Keep cash free before you lock any.",
  "Opening a lock early costs a fee.",
];

const SAVINGS_ON = NETWORK === "testnet" && Boolean(process.env.NEXT_PUBLIC_SAVINGS_VAULT_CONTRACT);

/** The same tip all day on this device, the next one tomorrow. */
export function quoteOfTheDay(now = new Date(), savings = SAVINGS_ON): string {
  const list = [...MONEY_QUOTES, ...(savings ? SAVINGS_QUOTES : [])];
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
  // Stepping through by a stride mixes the themes, so a week is not all about one thing.
  let stride = 11;
  while (gcd(stride, list.length) !== 1) stride++;
  return list[(day * stride) % list.length];
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}
