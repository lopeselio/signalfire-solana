//! Bid hashes, auction scoring, milestones, the payout policy and lookalike names.
//! Identical to packages/core (shared vectors in the tests).

use solana_sha256_hasher::hash;

pub const MILESTONES: u8 = 3;
/// A buy counts as a campaign result only if it spends at least 1 USDC.
pub const MIN_ATTRIB: u64 = 1_000_000;
/// The bond a creator posts with a sealed bid: 0.5 USDC, returned on reveal, forfeited to the treasury if not.
pub const BID_BOND: u64 = 500_000;
pub const BURST_SECS: i64 = 60;
pub const HOUR_SECS: i64 = 3_600;

pub fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push(DIGITS[(b >> 4) as usize] as char);
        s.push(DIGITS[(b & 15) as usize] as char);
    }
    s
}

pub fn sha(s: &str) -> [u8; 32] {
    hash(s.as_bytes()).to_bytes()
}

/// sha256("signalfire|pitch|<pitch>"): what a creator seals inside its bid.
pub fn pitch_hash(pitch: &str) -> [u8; 32] {
    sha(&format!("signalfire|pitch|{pitch}"))
}

/// sha256("signalfire|bid|<campaign>|<creator base58>|<price micro-USDC>|<pitch hash hex>|<salt>")
pub fn bid_hash(campaign: u32, creator: &str, price: u64, pitch_hash: &[u8; 32], salt: &str) -> [u8; 32] {
    sha(&format!("signalfire|bid|{campaign}|{creator}|{price}|{}|{salt}", hex(pitch_hash)))
}

pub fn rep_bps(completed: u32, missed: u32) -> i64 {
    (500 * completed as i64 - 1000 * missed as i64).clamp(-2000, 3000)
}

/// Lower is better: the price discounted by reputation.
pub fn score(price: u64, rep: i64) -> u128 {
    price as u128 * 10_000 / (10_000 + rep) as u128
}

pub fn credible(price: u64, budget: u64, min_bid_bps: u16) -> bool {
    price > 0 && price <= budget && price as u128 >= budget as u128 * min_bid_bps as u128 / 10_000
}

/// Results needed to unlock milestone k (1-based).
pub fn threshold(target: u32, k: u8) -> u32 {
    (target * k as u32).div_ceil(MILESTONES as u32)
}

pub fn milestone_amount(price: u64, k: u8) -> u64 {
    let third = price / MILESTONES as u64;
    if k < MILESTONES {
        third
    } else {
        price - third * (MILESTONES as u64 - 1)
    }
}

pub fn unlocked(target: u32, results: u32) -> u8 {
    let mut k = 0;
    while k < MILESTONES && results >= threshold(target, k + 1) {
        k += 1;
    }
    k
}

pub const FLAG_BURST: u8 = 1;
pub const FLAG_NEW_PAYEE: u8 = 2;
pub const FLAG_OVER_CAP: u8 = 4;
pub const FLAG_RATE_LIMIT: u8 = 8;
pub const FLAG_LOOKALIKE: u8 = 16;

pub const OUTCOME_PAID: u8 = 0;
pub const OUTCOME_HELD_OVER_CAP: u8 = 1;
pub const OUTCOME_HELD_RATE_LIMIT: u8 = 2;
pub const OUTCOME_ADMITTED: u8 = 3;
pub const OUTCOME_REFUSED: u8 = 4;

pub struct PayoutCheck<'a> {
    pub amount: u64,
    pub price: u64,
    pub paid_so_far: u64,
    pub max_payout: u64,
    pub payouts_per_hour: u8,
    /// Times of the startup's recent payouts (0 = empty slot).
    pub recent: &'a [i64],
    pub last_payout: i64,
    pub now: i64,
    pub prior_payouts_to_payee: u32,
}

/// The outcome (OUTCOME_*) and the audit flags (FLAG_*).
pub fn evaluate_payout(c: &PayoutCheck) -> (u8, u8) {
    let mut flags = 0;
    let over_cap = c.amount > c.max_payout || c.paid_so_far.saturating_add(c.amount) > c.price;
    let in_hour = c.recent.iter().filter(|t| **t > 0 && c.now.saturating_sub(**t) < HOUR_SECS).count() as u32;
    let rate_limited = in_hour >= c.payouts_per_hour as u32;
    if over_cap {
        flags |= FLAG_OVER_CAP;
    }
    if rate_limited {
        flags |= FLAG_RATE_LIMIT;
    }
    if c.last_payout > 0 && c.now.saturating_sub(c.last_payout) < BURST_SECS {
        flags |= FLAG_BURST;
    }
    if c.prior_payouts_to_payee == 0 {
        flags |= FLAG_NEW_PAYEE;
    }
    let outcome = if over_cap {
        OUTCOME_HELD_OVER_CAP
    } else if rate_limited {
        OUTCOME_HELD_RATE_LIMIT
    } else {
        OUTCOME_PAID
    };
    (outcome, flags)
}

/// A creator name: 3 to 24 characters of a-z, 0-9 and '-'.
pub fn valid_name(name: &str) -> bool {
    (3..=24).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

pub fn normalize(name: &str) -> String {
    name.to_ascii_lowercase()
        .chars()
        .map(|c| match c {
            '0' => 'o',
            '1' => 'l',
            '3' => 'e',
            '5' => 's',
            c => c,
        })
        .collect()
}

pub fn levenshtein(a: &str, b: &str) -> usize {
    let a = a.as_bytes();
    let b = b.as_bytes();
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for i in 1..=a.len() {
        let mut diag = prev[0];
        prev[0] = i;
        for j in 1..=b.len() {
            let tmp = prev[j];
            prev[j] = (prev[j] + 1).min(prev[j - 1] + 1).min(diag + usize::from(a[i - 1] != b[j - 1]));
            diag = tmp;
        }
    }
    prev[b.len()]
}

/// True when `candidate` imitates an admitted name: equal after mapping 0→o, 1→l, 3→e, 5→s, or one edit away.
pub fn is_lookalike(candidate: &str, existing: &str) -> bool {
    if candidate == existing {
        return false;
    }
    let a = normalize(candidate);
    let b = normalize(existing);
    if a == b {
        return true;
    }
    a.len().min(b.len()) >= 4 && levenshtein(&a, &b) <= 1
}

/// A startup symbol: 2 to 8 characters of A-Z and 0-9.
pub fn valid_symbol(symbol: &str) -> bool {
    (2..=8).contains(&symbol.len()) && symbol.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
}
