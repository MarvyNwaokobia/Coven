import { NETWORK } from "@/lib/network";

/**
 * Short money tips, one a day, about money as it is handled in Coven. Written for Coven, so none of
 * them is attributed to anyone. Keep each under 40 characters so it fits one line on a phone, and only
 * mention things the app can do.
 */
export const MONEY_QUOTES = [
  "Give every account a job.",
  "Fill Emergency before you need it.",
  "Flex is for fun. Enjoy it guilt-free.",
  "Put Family money aside first.",
  "Name your account after your dream.",
  "Let a share of each payment save.",
  "Ten percent aside is a fine start.",
  "Move leftovers into Savings.",
  "Pay rent from its own account.",
  "What sits in Main gets spent.",
  "Split it in Circles, not in your head.",
  "A circle goal grows faster.",
  "Friends who save together, stay.",
  "Settle your splits early.",
  "Ask for what you are owed. Kindly.",
  "A request beats an awkward reminder.",
  "Add a note. Future you will thank you.",
  "Check your history every Friday.",
  "Watch the balance after each payment.",
  "Download a statement, meet your habits.",
  "Hide your balance, not your goals.",
  "Your PIN is yours. Never share it.",
  "Check the name before you send.",
  "Scan, check the amount, then pay.",
  "Think in your own currency too.",
  "Save first, then send.",
  "Small top-ups add up.",
  "Payday is the best day to sort money.",
  "One account for family keeps the peace.",
  "Treats are fine when they are planned.",
  "A quiet Emergency account is winning.",
  "Start an account for December now.",
  "School fees like an early start.",
  "Give birthdays their own account.",
  "Know what is free to spend today.",
  "Tidy your accounts once a week.",
  "Rename an account when plans change.",
  "Invite a friend who saves.",
  "Celebrate every account you fill.",
  "Check before you help, then give freely.",
  "Money with a name stays longer.",
  "One dollar saved still counts.",
  "Spend from the account made for it.",
  "Top up Emergency after you use it.",
  "Agree the split before the bill lands.",
  "Your future self is in Savings.",
];

/** Tips about Lock and Target, shown only where those are switched on. */
export const SAVINGS_QUOTES = [
  "Lock it, and let it rest.",
  "A target needs a date.",
  "Lock the rent before it wanders.",
  "Watch your target bar climb.",
  "Lock only what you can wait for.",
  "Halfway to a target? Keep going.",
  "Opening a lock early costs a fee.",
  "Turn a wish into a target.",
];

const SAVINGS_ON = NETWORK === "testnet" && Boolean(process.env.NEXT_PUBLIC_SAVINGS_VAULT_CONTRACT);

/** The same tip all day on this device, the next one tomorrow. */
export function quoteOfTheDay(now = new Date(), savings = SAVINGS_ON): string {
  // Lock and target tips are spread through the list rather than all coming in one week.
  const list = [...MONEY_QUOTES];
  if (savings) SAVINGS_QUOTES.forEach((q, i) => list.splice(i * 6 + 3, 0, q));
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
  return list[day % list.length];
}
