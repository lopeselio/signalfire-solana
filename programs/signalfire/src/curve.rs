//! The bonding curve, identical to packages/core/src/curve.ts (shared vector in the tests).
//!
//! Prices are kept in "scaled" quote units: 1 micro-USDC = 10^18 scaled units, so the constants are the same
//! numbers as the NEAR version (where 1 NEAR = 10^24 yocto) with 1 USDC in place of 1 NEAR.
//!
//! Price per raw token unit at circulating supply x: p(x) = A + B·x scaled units.
//! cost(x0, x1) = A·(x1−x0) + B·(x1²−x0²)/2, exact because B is even.
//! A buyer pays ceil(cost / SCALE) micro-USDC and a seller receives floor(cost / SCALE), so the reserve can always
//! buy back every token in circulation.

pub const DECIMALS: u8 = 6;
pub const UNIT: u128 = 1_000_000;
/// 1,000,000 tokens, minted once to the curve. The mint authority is then removed.
pub const SUPPLY: u128 = 1_000_000 * UNIT;
pub const SCALE: u128 = 1_000_000_000_000_000_000;
pub const A: u128 = 100_000_000_000_000;
pub const B: u128 = 10_000;
pub const FEE_BPS: u128 = 200;
/// The largest single buy: 100,000 USDC.
pub const MAX_BUY: u128 = 100_000 * 1_000_000;

pub fn cost_scaled(x0: u128, x1: u128) -> u128 {
    debug_assert!(x1 >= x0);
    A * (x1 - x0) + B * (x1 * x1 - x0 * x0) / 2
}

/// Micro-USDC a buyer pays to move the curve from x0 to x1 (rounded up).
pub fn buy_cost(x0: u128, x1: u128) -> u128 {
    cost_scaled(x0, x1).div_ceil(SCALE)
}

/// Micro-USDC a seller receives for moving the curve from x1 down to x0 (rounded down).
pub fn sell_proceeds(x0: u128, x1: u128) -> u128 {
    cost_scaled(x0, x1) / SCALE
}

/// Micro-USDC per whole token at circulating supply x, rounded down.
pub fn price_per_token(x: u128) -> u128 {
    (A + B * x) * UNIT / SCALE
}

pub fn isqrt(n: u128) -> u128 {
    if n < 2 {
        return n;
    }
    let mut x = n;
    let mut y = x / 2 + 1;
    while y < x {
        x = y;
        y = (x + n / x) / 2;
    }
    x
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub struct BuyQuote {
    pub fee: u128,
    pub net: u128,
    pub tokens: u128,
    pub cost: u128,
}

/// Spending `gross` micro-USDC at circulating supply x0: 2% fee to the treasury, the rest buys up the curve.
/// The buyer is charged only `fee + cost`; `net − cost` (rounding dust) never leaves their account.
pub fn quote_buy(x0: u128, gross: u128) -> BuyQuote {
    let fee = gross * FEE_BPS / 10_000;
    let net = gross - fee;
    let base = A + B * x0;
    let mut x1 = (isqrt(base * base + 2 * B * net * SCALE) - A) / B;
    if x1 > SUPPLY {
        x1 = SUPPLY;
    }
    if x1 < x0 {
        x1 = x0;
    }
    // isqrt rounds down, so cost(x0, x1) ≤ net·SCALE; step back if the ceiling would exceed net anyway.
    while x1 > x0 && buy_cost(x0, x1) > net {
        x1 -= 1;
    }
    BuyQuote { fee, net, tokens: x1 - x0, cost: buy_cost(x0, x1) }
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub struct SellQuote {
    pub proceeds: u128,
    pub fee: u128,
    pub out: u128,
}

pub fn quote_sell(x0: u128, tokens: u128) -> SellQuote {
    let proceeds = sell_proceeds(x0 - tokens, x0);
    let fee = proceeds * FEE_BPS / 10_000;
    SellQuote { proceeds, fee, out: proceeds - fee }
}
