// Bid hashes, auction scoring, milestones, the payout policy and lookalike names.
// Identical to programs/signalfire/src/rules.rs (shared vectors in test/vectors.test.ts).
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

export const MILESTONES = 3;
export const MIN_ATTRIB = 1_000_000n;
export const BID_BOND = 500_000n;
export const BURST_SECS = 60;
export const HOUR_SECS = 3_600;

export const sha = (s: string): Uint8Array => sha256(utf8ToBytes(s));
export const hex = bytesToHex;
export const pitchHash = (pitch: string): Uint8Array => sha(`signalfire|pitch|${pitch}`);
export const bidHash = (campaign: number, creator: string, price: bigint, pitchHash: Uint8Array, salt: string): Uint8Array =>
  sha(`signalfire|bid|${campaign}|${creator}|${price}|${hex(pitchHash)}|${salt}`);

export const repBps = (completed: number, missed: number): number => Math.min(3000, Math.max(-2000, 500 * completed - 1000 * missed));
export const score = (price: bigint, rep: number): bigint => (price * 10_000n) / BigInt(10_000 + rep);
export const credible = (price: bigint, budget: bigint, minBidBps: number): boolean =>
  price > 0n && price <= budget && price >= (budget * BigInt(minBidBps)) / 10_000n;

export const threshold = (target: number, k: number): number => Math.ceil((target * k) / MILESTONES);
export function milestoneAmount(price: bigint, k: number): bigint {
  const third = price / BigInt(MILESTONES);
  return k < MILESTONES ? third : price - third * BigInt(MILESTONES - 1);
}
export function unlocked(target: number, results: number): number {
  let k = 0;
  while (k < MILESTONES && results >= threshold(target, k + 1)) k++;
  return k;
}

export const FLAG = { burst: 1, new_payee: 2, over_cap: 4, rate_limit: 8, lookalike: 16 } as const;
export const OUTCOME = ["paid", "held:over_cap", "held:rate_limit", "admitted", "refused"] as const;
export const flagNames = (flags: number): string[] => Object.entries(FLAG).filter(([, b]) => flags & b).map(([n]) => n);

export interface PayoutCheck {
  amount: bigint;
  price: bigint;
  paidSoFar: bigint;
  maxPayout: bigint;
  payoutsPerHour: number;
  recent: number[];
  lastPayout: number;
  now: number;
  priorPayoutsToPayee: number;
}

/** [outcome index into OUTCOME, flags]. */
export function evaluatePayout(c: PayoutCheck): [number, number] {
  let flags = 0;
  const overCap = c.amount > c.maxPayout || c.paidSoFar + c.amount > c.price;
  const inHour = c.recent.filter((t) => t > 0 && c.now - t < HOUR_SECS).length;
  const rateLimited = inHour >= c.payoutsPerHour;
  if (overCap) flags |= FLAG.over_cap;
  if (rateLimited) flags |= FLAG.rate_limit;
  if (c.lastPayout > 0 && c.now - c.lastPayout < BURST_SECS) flags |= FLAG.burst;
  if (c.priorPayoutsToPayee === 0) flags |= FLAG.new_payee;
  return [overCap ? 1 : rateLimited ? 2 : 0, flags];
}

export const validName = (n: string): boolean => /^[a-z0-9-]{3,24}$/.test(n);
export const validSymbol = (s: string): boolean => /^[A-Z0-9]{2,8}$/.test(s);
export const normalize = (n: string): string =>
  n.toLowerCase().replace(/[0135]/g, (c) => ({ "0": "o", "1": "l", "3": "e", "5": "s" })[c]!);

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

export function isLookalike(candidate: string, existing: string): boolean {
  if (candidate === existing) return false;
  const a = normalize(candidate);
  const b = normalize(existing);
  if (a === b) return true;
  return Math.min(a.length, b.length) >= 4 && levenshtein(a, b) <= 1;
}
