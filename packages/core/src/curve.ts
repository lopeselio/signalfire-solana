// The bonding curve, identical to programs/signalfire/src/curve.rs (shared vectors in test/vectors.test.ts).
// Scaled units: 1 micro-USDC = 10^18. Price per raw unit at circulating x: p(x) = A + B·x.
// Buyers pay ceil(cost / SCALE) micro-USDC, sellers receive floor(cost / SCALE).

export const DECIMALS = 6;
export const UNIT = 1_000_000n;
export const SUPPLY = 1_000_000n * UNIT;
export const SCALE = 10n ** 18n;
export const A = 100_000_000_000_000n;
export const B = 10_000n;
export const FEE_BPS = 200n;
export const MAX_BUY = 100_000n * 1_000_000n;

export const costScaled = (x0: bigint, x1: bigint): bigint => A * (x1 - x0) + (B * (x1 * x1 - x0 * x0)) / 2n;
const divCeil = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;
export const buyCost = (x0: bigint, x1: bigint): bigint => divCeil(costScaled(x0, x1), SCALE);
export const sellProceeds = (x0: bigint, x1: bigint): bigint => costScaled(x0, x1) / SCALE;
/** Micro-USDC per whole token at circulating supply x. */
export const pricePerToken = (x: bigint): bigint => ((A + B * x) * UNIT) / SCALE;

export function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = n;
  let y = x / 2n + 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

export interface BuyQuote {
  fee: bigint;
  net: bigint;
  tokens: bigint;
  cost: bigint;
}

export function quoteBuy(x0: bigint, gross: bigint): BuyQuote {
  const fee = (gross * FEE_BPS) / 10_000n;
  const net = gross - fee;
  const base = A + B * x0;
  let x1 = (isqrt(base * base + 2n * B * net * SCALE) - A) / B;
  if (x1 > SUPPLY) x1 = SUPPLY;
  if (x1 < x0) x1 = x0;
  while (x1 > x0 && buyCost(x0, x1) > net) x1 -= 1n;
  return { fee, net, tokens: x1 - x0, cost: buyCost(x0, x1) };
}

export interface SellQuote {
  proceeds: bigint;
  fee: bigint;
  out: bigint;
}

export function quoteSell(x0: bigint, tokens: bigint): SellQuote {
  const proceeds = sellProceeds(x0 - tokens, x0);
  const fee = (proceeds * FEE_BPS) / 10_000n;
  return { proceeds, fee, out: proceeds - fee };
}

/** The smallest token amount a buyer accepts at `slippageBps` below the quote. */
export const minOut = (quoted: bigint, slippageBps = 100n): bigint => (quoted * (10_000n - slippageBps)) / 10_000n;
