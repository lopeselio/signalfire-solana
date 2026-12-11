// Display helpers. USDC and tokens both have 6 decimals.
export function units(raw: bigint, decimals = 6, maxFrac = 2): string {
  const neg = raw < 0n;
  const v = neg ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  let frac = (v % base).toString().padStart(decimals, "0").slice(0, maxFrac).replace(/0+$/, "");
  const s = whole.toLocaleString("en-US") + (frac ? "." + frac : "");
  return neg ? "-" + s : s;
}
export const usdc = (raw: bigint, maxFrac = 2): string => `${units(raw, 6, maxFrac)} USDC`;
export function parseUnits(s: string, decimals = 6): bigint {
  const [w, f = ""] = s.trim().replace(/,/g, "").split(".");
  if (!/^\d*$/.test(w) || !/^\d*$/.test(f)) throw new Error(`not a number: ${s}`);
  return BigInt(w || "0") * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}
