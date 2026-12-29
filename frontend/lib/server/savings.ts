/**
 * Server side of savings. SavingsVault is the source of truth: balances, dates and what is allowed
 * are all read from it, and movements are recorded only from the events of a settled transaction.
 */
import { ethers } from "ethers";
import { getArcProvider, getUsdcContract, SAVINGS_VAULT_ABI, toUsdcUnits, fromUsdcUnits } from "@/lib/contracts";
import { NETWORK } from "@/lib/network";
import { getSupabaseAdmin } from "@/lib/supabase";
import { autoSaveChoices, autoSaveRuleOf, LOCK_DURATIONS, MAX_LOCK_DAYS, timesAllowed, type SavingsPosition } from "@/lib/savings";

const KIND = { None: 0, Flex: 1, Lock: 2, Target: 3 } as const;
const ZERO = BigInt(0);

/** Null when savings is switched off. Testnet only until the contract has been audited. */
export function savingsVaultAddress(): string | null {
  return NETWORK === "testnet" ? process.env.NEXT_PUBLIC_SAVINGS_VAULT_CONTRACT || null : null;
}

export function vaultContract() {
  return new ethers.Contract(savingsVaultAddress()!, SAVINGS_VAULT_ABI, getArcProvider());
}

export interface OnChainPosition {
  kind: number;
  closed: boolean;
  unlockAt: number;
  balance: bigint;
  goalAmount: bigint;
}

export async function readPosition(wallet: string, id: number): Promise<OnChainPosition> {
  const p = await vaultContract().getPosition(wallet, id);
  return { kind: Number(p.kind), closed: p.closed, unlockAt: Number(p.unlockAt), balance: p.balance, goalAmount: p.goalAmount };
}

/** The chain's clock, which is the one the contract uses. */
export async function chainNow(): Promise<number> {
  const block = await getArcProvider().getBlock("latest");
  return block?.timestamp ?? Math.floor(Date.now() / 1000);
}

/** Every open position of a wallet, Flex first (even when nothing is in it yet). */
export async function listPositions(wallet: string, names: Map<number, string>): Promise<SavingsPosition[]> {
  const count = Number(await vaultContract().positionCount(wallet));
  const [now, ...chain] = await Promise.all([
    chainNow(),
    ...Array.from({ length: count + 1 }, (_, id) => readPosition(wallet, id)),
  ]);

  return chain.flatMap((p, id): SavingsPosition[] => {
    if (p.closed) return [];
    const kind = id === 0 ? "flex" : p.kind === KIND.Lock ? "lock" : "target";
    return [
      {
        id,
        kind,
        name: id === 0 ? "Flex" : (names.get(id) ?? (kind === "lock" ? "Lock" : "Target")),
        balance: fromUsdcUnits(p.balance),
        goal: kind === "target" ? fromUsdcUnits(p.goalAmount) : null,
        date: id === 0 ? null : p.unlockAt,
        locked: kind === "lock" && now < p.unlockAt,
      },
    ];
  });
}

/** The address that holds this user's savings, lower-cased; null when there is none or it cannot be read. */
export async function savingsCustodyOf(userId: string): Promise<string | null> {
  if (!savingsVaultAddress()) return null;
  try {
    const { data } = await getSupabaseAdmin().from("users").select("wallet_address").eq("id", userId).maybeSingle();
    if (!data?.wallet_address) return null;
    const custody: string = await vaultContract().custodyOf(data.wallet_address);
    return custody === ethers.ZeroAddress ? null : custody.toLowerCase();
  } catch (e) {
    console.error("Could not read the savings custody address:", e);
    return null;
  }
}

/** A request the user can fix, as opposed to something going wrong on our side. */
export class SavingsError extends Error {}

function amountUnits(value: unknown, { allowZero = false } = {}): bigint {
  const text = String(value ?? "").trim();
  if (!/^\d{1,12}(\.\d{1,6})?$/.test(text)) throw new SavingsError("Enter an amount with at most 6 decimal places");
  const units = toUsdcUnits(text);
  if (units === ZERO && !allowZero) throw new SavingsError("Enter an amount above zero");
  return units;
}

function positionId(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new SavingsError("Choose what to save into");
  return value;
}

export function cleanName(value: unknown): string {
  return String(value ?? "").trim().slice(0, 40);
}

export interface VaultCall {
  abiFunctionSignature: string;
  abiParameters: string[];
  /** USDC the vault will pull from the wallet now; needs an allowance when above zero. */
  pulls: bigint;
  /** A change to auto-save: what it may take later in total, zero when it is being stopped. */
  auto?: { positionId: number; total: bigint };
}

/**
 * Turn a request into the contract call to approve, refusing here what the contract would refuse, so
 * people hear about it before they enter their PIN. Mirrors SavingsVault's own checks.
 */
export async function prepareCall(wallet: string, body: Record<string, unknown>): Promise<VaultCall> {
  const now = await chainNow();
  const call = (abiFunctionSignature: string, params: (bigint | number)[], pulls = ZERO): VaultCall => ({
    abiFunctionSignature,
    abiParameters: params.map(String),
    pulls,
  });
  const affordable = async (units: bigint) => {
    if (units > ((await getUsdcContract().balanceOf(wallet)) as bigint)) {
      throw new SavingsError("Your wallet does not have that much USDC");
    }
    return units;
  };

  switch (body.action) {
    case "open-lock": {
      const days = Number(body.days);
      const duration =
        body.duration !== "custom"
          ? LOCK_DURATIONS.find((d) => d.id === body.duration)
          : Number.isInteger(days) && days >= 1 && days <= MAX_LOCK_DAYS
            ? { seconds: days * 86400 }
            : null;
      if (!duration) {
        throw new SavingsError(body.duration === "custom" ? `Lock for between 1 and ${MAX_LOCK_DAYS} days` : "Choose how long to lock for");
      }
      if (!cleanName(body.name)) throw new SavingsError("Give your lock a name");
      const units = await affordable(amountUnits(body.amountUsdc));
      return call("openLock(uint256,uint256)", [now + duration.seconds, units], units);
    }
    case "open-target": {
      if (!cleanName(body.name)) throw new SavingsError("Give your target a name");
      const goal = amountUnits(body.goalUsdc);
      const date = Math.floor(Date.parse(`${body.targetDate}T23:59:59Z`) / 1000);
      if (!Number.isFinite(date) || date <= now) throw new SavingsError("Choose a date in the future");
      const units = await affordable(amountUnits(body.amountUsdc || "0", { allowZero: true }));
      return call("openTarget(uint256,uint256,uint256)", [goal, date, units], units);
    }
    case "deposit":
    case "withdraw":
    case "break-lock": {
      const id = positionId(body.positionId);
      const p = await readPosition(wallet, id);
      if (p.kind === KIND.None && id !== 0) throw new SavingsError("That savings plan was not found");
      if (p.closed) throw new SavingsError("That savings plan is already closed");
      const locked = p.kind === KIND.Lock && now < p.unlockAt;

      if (body.action === "break-lock") {
        if (p.kind !== KIND.Lock) throw new SavingsError("Only a lock can be broken");
        if (!locked) throw new SavingsError("This lock has unlocked - withdraw it with no penalty");
        return call("breakLock(uint256)", [id]);
      }
      const units = amountUnits(body.amountUsdc);
      if (body.action === "deposit") {
        if (p.kind === KIND.Lock && !locked) throw new SavingsError("This lock has unlocked - start a new one");
        await affordable(units);
        return call("deposit(uint256,uint256)", [id, units], units);
      }
      if (locked) throw new SavingsError("This money is still locked");
      if (units > p.balance) throw new SavingsError("That is more than you have saved here");
      return call("withdraw(uint256,uint256)", [id, units]);
    }
    case "auto-save": {
      const id = positionId(body.positionId);
      const p = await readPosition(wallet, id);
      if (id === 0 || p.kind === KIND.None) throw new SavingsError("That savings plan was not found");
      if (p.closed) throw new SavingsError("That savings plan is already closed");
      if (p.kind === KIND.Lock && now >= p.unlockAt) throw new SavingsError("This lock has unlocked - start a new one");
      const every = autoSaveChoices().find((e) => e.id === body.every);
      const times = body.times;
      if (!every || !timesAllowed(every, times)) throw new SavingsError("Choose how often and how many times");
      const units = amountUnits(body.amountUsdc);
      const rule = autoSaveRuleOf(every, units, times);
      return { ...call("setAutoSave(uint256,uint256,uint256)", [id, rule.max, rule.period]), auto: { positionId: id, total: units * BigInt(times) } };
    }
    case "stop-auto-save": {
      const id = positionId(body.positionId);
      if ((await vaultContract().getAutoSave(wallet, id)).maxPerPeriod === ZERO) throw new SavingsError("Auto-save is already off");
      return { ...call("cancelAutoSave(uint256)", [id]), auto: { positionId: id, total: ZERO } };
    }
    default:
      throw new SavingsError("Unknown savings action");
  }
}

export interface Movement {
  positionId: number;
  type: "open" | "deposit" | "withdraw" | "break";
  amount: number;
  fee: number;
}

/** What a settled transaction did to `wallet`'s savings, read from the vault's own events. */
export async function movementFromTx(txHash: string, wallet: string): Promise<Movement | null> {
  const receipt = await getArcProvider().getTransactionReceipt(txHash);
  if (!receipt) return null;
  const iface = new ethers.Interface(SAVINGS_VAULT_ABI);
  const vault = savingsVaultAddress()!.toLowerCase();

  let opened: number | null = null;
  let movement: Movement | null = null;
  for (const log of receipt.logs) {
    // Only the vault's events, and only this user's: a smart-account bundle can carry other people's.
    if (log.address.toLowerCase() !== vault) continue;
    const event = iface.parseLog(log);
    if (!event || String(event.args.user).toLowerCase() !== wallet.toLowerCase()) continue;
    const id = Number(event.args.id);
    if (event.name === "LockOpened" || event.name === "TargetOpened") opened = id;
    if (event.name === "Deposited") movement = { positionId: id, type: "deposit", amount: fromUsdcUnits(event.args.amount), fee: 0 };
    if (event.name === "Withdrawn") movement = { positionId: id, type: "withdraw", amount: fromUsdcUnits(event.args.amount), fee: 0 };
    if (event.name === "LockBroken") {
      movement = { positionId: id, type: "break", amount: fromUsdcUnits(event.args.returned), fee: fromUsdcUnits(event.args.penalty) };
    }
  }
  if (opened === null) return movement;
  return { positionId: opened, type: "open", amount: movement?.amount ?? 0, fee: 0 };
}
