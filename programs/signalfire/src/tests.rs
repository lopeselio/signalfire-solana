//! Pure-logic tests. The vectors marked SHARED are repeated in packages/core so both sides agree byte for byte.

use crate::curve::*;
use crate::rules::*;

#[test]
fn curve_round_trip_never_drains_the_reserve() {
    let mut x = 0u128;
    let mut reserve = 0u128;
    for gross in [1_000_000u128, 37_000_001, 5_000_000_000, 123, 999_999_999] {
        let q = quote_buy(x, gross);
        assert!(q.cost <= q.net, "charged more than the net amount");
        assert_eq!(q.fee, gross * 200 / 10_000);
        x += q.tokens;
        reserve += q.cost;
        assert!(reserve >= sell_proceeds(0, x), "reserve below buy-back value");
    }
    // Sell everything back, one chunk at a time.
    while x > 0 {
        let chunk = (x / 3).max(1);
        let s = quote_sell(x, chunk);
        assert!(s.proceeds <= reserve);
        reserve -= s.proceeds;
        x -= chunk;
    }
    assert!(reserve < 100, "rounding dust only: {reserve}");
}

#[test]
fn curve_buys_the_most_tokens_net_allows() {
    let q = quote_buy(0, 1_000_000);
    assert!(buy_cost(0, q.tokens + 1) > q.net);
    let q = quote_buy(400_000 * UNIT, 25_000_000);
    assert!(buy_cost(400_000 * UNIT, 400_000 * UNIT + q.tokens + 1) > q.net);
}

#[test]
fn curve_caps_at_supply() {
    let q = quote_buy(SUPPLY - 10, 100_000_000_000);
    assert_eq!(q.tokens, 10);
    let all = buy_cost(0, SUPPLY);
    assert_eq!(all, 5_100_000_000); // 5,100 USDC buys the whole curve
}

/// SHARED vector: curve.
#[test]
fn shared_curve_vector() {
    assert_eq!(price_per_token(0), 100);
    assert_eq!(price_per_token(SUPPLY), 10_100);
    let q = quote_buy(0, 10_000_000);
    assert_eq!((q.fee, q.net, q.tokens, q.cost), (200_000, 9_800_000, 35_387_222_871, 9_800_000));
    let q = quote_buy(250_000 * UNIT, 2_000_000);
    assert_eq!((q.fee, q.net, q.tokens, q.cost), (40_000, 1_960_000, 752_756_457, 1_960_000));
    let s = quote_sell(250_000 * UNIT, 1_000 * UNIT);
    assert_eq!((s.proceeds, s.fee, s.out), (2_595_000, 51_900, 2_543_100));
}

/// SHARED vector: bid hash, pitch hash.
#[test]
fn shared_hash_vector() {
    let ph = pitch_hash("Short videos with Glowpath's founders");
    assert_eq!(hex(&ph), "cd4e8542463c93951691ff8a3f3a74ebe90c92b3dfa9ede05a1c5e7d1affbbc9");
    let h = bid_hash(7, "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin", 120_000_000, &ph, "s4lt");
    assert_eq!(hex(&h), "495ca25fb0b6ea398b02b1a10feba3f57362597d14bf8bacbeaace5c1b393e80");
}

#[test]
fn scoring_and_credibility() {
    assert_eq!(rep_bps(0, 0), 0);
    assert_eq!(rep_bps(10, 0), 3000);
    assert_eq!(rep_bps(0, 5), -2000);
    assert_eq!(score(100_000_000, 0), 100_000_000);
    assert_eq!(score(100_000_000, 3000), 76_923_076);
    assert_eq!(score(100_000_000, -2000), 125_000_000);
    assert!(credible(40_000_000, 200_000_000, 2_000));
    assert!(!credible(39_999_999, 200_000_000, 2_000));
    assert!(!credible(200_000_001, 200_000_000, 2_000));
    assert!(!credible(0, 200_000_000, 0));
}

#[test]
fn milestones() {
    assert_eq!((threshold(10, 1), threshold(10, 2), threshold(10, 3)), (4, 7, 10));
    assert_eq!(unlocked(10, 3), 0);
    assert_eq!(unlocked(10, 4), 1);
    assert_eq!(unlocked(10, 10), 3);
    assert_eq!(unlocked(1, 1), 3);
    assert_eq!(milestone_amount(100, 1) + milestone_amount(100, 2) + milestone_amount(100, 3), 100);
    assert_eq!(milestone_amount(100, 3), 34);
}

#[test]
fn payout_policy() {
    let base = PayoutCheck {
        amount: 30,
        price: 90,
        paid_so_far: 0,
        max_payout: 50,
        payouts_per_hour: 2,
        recent: &[],
        last_payout: 0,
        now: 10_000,
        prior_payouts_to_payee: 0,
    };
    assert_eq!(evaluate_payout(&base), (OUTCOME_PAID, FLAG_NEW_PAYEE));
    let over = PayoutCheck { amount: 60, ..base };
    assert_eq!(evaluate_payout(&over), (OUTCOME_HELD_OVER_CAP, FLAG_OVER_CAP | FLAG_NEW_PAYEE));
    let recent = [9_990, 9_000, 1];
    let busy = PayoutCheck { recent: &recent, last_payout: 9_990, prior_payouts_to_payee: 1, ..base };
    assert_eq!(evaluate_payout(&busy), (OUTCOME_HELD_RATE_LIMIT, FLAG_RATE_LIMIT | FLAG_BURST));
    let past = PayoutCheck { paid_so_far: 70, ..base };
    assert_eq!(evaluate_payout(&past).0, OUTCOME_HELD_OVER_CAP);
}

#[test]
fn lookalikes() {
    assert!(is_lookalike("n0va", "nova"));
    assert!(is_lookalike("quil1", "quill"));
    assert!(is_lookalike("embers", "ember"));
    assert!(!is_lookalike("nova", "nova"));
    assert!(!is_lookalike("quill", "ember"));
    assert!(!is_lookalike("abc", "abd")); // too short to judge by one edit
    assert!(valid_name("creator-nova"));
    assert!(!valid_name("Nova"));
    assert!(!valid_name("no"));
    assert!(valid_symbol("GLOW"));
    assert!(!valid_symbol("glow"));
}
