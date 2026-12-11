// SHARED vectors: the same numbers are asserted in programs/signalfire/src/tests.rs.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as c from "../src/index";

const U = c.UNIT;

test("curve vector", () => {
  assert.equal(c.pricePerToken(0n), 100n);
  assert.equal(c.pricePerToken(c.SUPPLY), 10_100n);
  assert.equal(c.buyCost(0n, c.SUPPLY), 5_100_000_000n);
  assert.deepEqual(c.quoteBuy(0n, 10_000_000n), { fee: 200_000n, net: 9_800_000n, tokens: 35_387_222_871n, cost: 9_800_000n });
  assert.deepEqual(c.quoteBuy(250_000n * U, 2_000_000n), { fee: 40_000n, net: 1_960_000n, tokens: 752_756_457n, cost: 1_960_000n });
  assert.deepEqual(c.quoteSell(250_000n * U, 1_000n * U), { proceeds: 2_595_000n, fee: 51_900n, out: 2_543_100n });
});

test("hash vector", () => {
  const ph = c.pitchHash("Short videos with Glowpath's founders");
  assert.equal(c.hex(ph), "cd4e8542463c93951691ff8a3f3a74ebe90c92b3dfa9ede05a1c5e7d1affbbc9");
  const h = c.bidHash(7, "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin", 120_000_000n, ph, "s4lt");
  assert.equal(c.hex(h), "495ca25fb0b6ea398b02b1a10feba3f57362597d14bf8bacbeaace5c1b393e80");
});

test("scoring, milestones, policy", () => {
  assert.equal(c.repBps(10, 0), 3000);
  assert.equal(c.repBps(0, 5), -2000);
  assert.equal(c.score(100_000_000n, 3000), 76_923_076n);
  assert.equal(c.score(100_000_000n, -2000), 125_000_000n);
  assert.ok(c.credible(40_000_000n, 200_000_000n, 2000));
  assert.ok(!c.credible(39_999_999n, 200_000_000n, 2000));
  assert.deepEqual([c.threshold(10, 1), c.threshold(10, 2), c.threshold(10, 3)], [4, 7, 10]);
  assert.equal(c.unlocked(10, 4), 1);
  assert.equal(c.unlocked(1, 1), 3);
  assert.equal(c.milestoneAmount(100n, 3), 34n);
  const base = { amount: 30n, price: 90n, paidSoFar: 0n, maxPayout: 50n, payoutsPerHour: 2, recent: [], lastPayout: 0, now: 10_000, priorPayoutsToPayee: 0 };
  assert.deepEqual(c.evaluatePayout(base), [0, c.FLAG.new_payee]);
  assert.deepEqual(c.evaluatePayout({ ...base, amount: 60n }), [1, c.FLAG.over_cap | c.FLAG.new_payee]);
  assert.deepEqual(c.evaluatePayout({ ...base, recent: [9_990, 9_000, 1], lastPayout: 9_990, priorPayoutsToPayee: 1 }), [2, c.FLAG.rate_limit | c.FLAG.burst]);
});

test("lookalikes and names", () => {
  assert.ok(c.isLookalike("n0va", "nova"));
  assert.ok(c.isLookalike("quil1", "quill"));
  assert.ok(c.isLookalike("embers", "ember"));
  assert.ok(!c.isLookalike("nova", "nova"));
  assert.ok(!c.isLookalike("abc", "abd"));
  assert.ok(c.validName("creator-nova") && !c.validName("Nova"));
  assert.ok(c.validSymbol("GLOW") && !c.validSymbol("glow"));
});

test("round trip leaves only dust and never drains the reserve", () => {
  let x = 0n;
  let reserve = 0n;
  for (const g of [1_000_000n, 37_000_001n, 5_000_000_000n, 123n, 999_999_999n]) {
    const q = c.quoteBuy(x, g);
    x += q.tokens;
    reserve += q.cost;
    assert.ok(reserve >= c.sellProceeds(0n, x));
  }
  while (x > 0n) {
    const chunk = x / 3n > 0n ? x / 3n : 1n;
    reserve -= c.quoteSell(x, chunk).proceeds;
    x -= chunk;
  }
  assert.ok(reserve >= 0n && reserve < 100n);
});

test("format", () => {
  assert.equal(c.usdc(12_345_678n), "12.34 USDC");
  assert.equal(c.parseUnits("1.5"), 1_500_000n);
  assert.equal(c.parseUnits("0.000001"), 1n);
});
