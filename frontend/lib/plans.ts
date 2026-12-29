/**
 * How far the balance goes across every automatic plan. They share the same money, so they are played
 * forward together in date order: looked at one by one, each could seem affordable when all are not.
 * Money still to come in is not counted.
 */

/** "main", or an account's id. */
export type PoolKey = string;

export interface Forecastable {
  key: string;
  from: PoolKey;
  /** Where it lands, when that is money other plans can draw on. Locks and goals are not. */
  to: PoolKey | null;
  amount: number;
  /** When the next turn is due, in milliseconds. */
  next: number;
  /** Time between turns, in milliseconds. */
  step: number;
  /** Turns still to come; null runs until stopped. */
  times: number | null;
  paused: boolean;
}

/** Looking further than this says nothing useful. */
export const MOST_TURNS = 60;

/** For each plan, how many of its coming turns the money covers. */
export function forecast(pools: Record<PoolKey, number>, plans: Forecastable[]): Map<string, number> {
  // Whole millionths, so sums stay exact.
  const left = new Map(Object.entries(pools).map(([k, v]) => [k, Math.round(v * 1e6)]));
  const covered = new Map(plans.map((p) => [p.key, 0]));
  const queue = plans.filter((p) => !p.paused).map((p) => ({ plan: p, at: p.next, turns: Math.min(p.times ?? MOST_TURNS, MOST_TURNS) }));
  while (queue.length) {
    queue.sort((a, b) => a.at - b.at);
    const turn = queue[0];
    const units = Math.round(turn.plan.amount * 1e6);
    if (units > (left.get(turn.plan.from) ?? 0)) {
      queue.shift();
      continue;
    }
    left.set(turn.plan.from, left.get(turn.plan.from)! - units);
    if (turn.plan.to) left.set(turn.plan.to, (left.get(turn.plan.to) ?? 0) + units);
    covered.set(turn.plan.key, covered.get(turn.plan.key)! + 1);
    turn.at += turn.plan.step;
    if (--turn.turns <= 0) queue.shift();
  }
  return covered;
}

/** "Your balance covers 2 of 3 turns". */
export function coverageText(covered: number, times: number | null): string {
  if (times !== null && covered >= Math.min(times, MOST_TURNS)) return times === 1 ? "Your balance covers it" : `Your balance covers all ${times} turns`;
  if (times === null && covered >= MOST_TURNS) return `Your balance covers more than ${MOST_TURNS} turns`;
  if (covered === 0) return "Your balance does not cover the next turn";
  return times === null ? `Your balance covers ${covered} ${covered === 1 ? "turn" : "turns"}` : `Your balance covers ${covered} of ${times} turns`;
}

/** This many turns missed in a row and the plan pauses, to be asked about. It is never removed. */
export const MISSES_BEFORE_PAUSE = 3;

export interface PlanView extends Forecastable {
  kind: "add" | "save";
  /** The account's id, or the lock or goal's number. */
  id: string;
  name: string;
  fromName: string;
  /** Today's turn could not be made and is being waited on. */
  waiting: boolean;
  covered: number;
}

export interface PlansAnswer {
  pools: Record<PoolKey, number>;
  plans: PlanView[];
}
