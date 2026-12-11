use anchor_lang::prelude::*;

pub const TERMS: &str = "An attention token is NOT equity, NOT a share of revenue, profits or the treasury, and NOT a \
promise of anything. Its trading fees can only fund the startup's marketing campaigns. Devnet only: no real money.";

pub const MAX_SCOUTS: usize = 4;
pub const MAX_COUNCIL: usize = 32;
pub const MAX_CREATORS: usize = 48;
pub const MAX_BIDS: u8 = 12;
pub const RECENT_PAYOUTS: usize = 8;
pub const TRADE_RING: usize = 120;
pub const NO_CAMPAIGN: u32 = u32::MAX;

/// Hard limits on what a founder may set (micro-USDC).
pub const LIMIT_CAMPAIGN_CAP: u64 = 100_000 * 1_000_000;
pub const LIMIT_PAYOUTS_PER_HOUR: u8 = RECENT_PAYOUTS as u8;
pub const MIN_WINDOW_SECS: i64 = 60;
pub const MAX_WINDOW_SECS: i64 = 30 * 24 * 3_600;
pub const VOTE_WINDOW_SECS: i64 = 7 * 24 * 3_600;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// The quote mint: Circle's devnet USDC (6 decimals) in the deployed hub.
    pub quote_mint: Pubkey,
    /// Scouts vet creators and publish evidence bundles. They never move money.
    #[max_len(MAX_SCOUTS)]
    pub scouts: Vec<Pubkey>,
    pub startups: u32,
    pub campaigns: u32,
    pub audit_len: u64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, PartialEq, Eq, Debug)]
pub struct Constraints {
    /// The largest budget a single campaign may have.
    pub campaign_cap: u64,
    /// A single payout above this is held.
    pub max_payout: u64,
    /// More payouts than this in an hour are held.
    pub payouts_per_hour: u8,
    /// A bid below budget·min_bid_bps/10⁴ is not credible.
    pub min_bid_bps: u16,
    /// Raw token units a wallet must hold to join (and stay on) the holders' council.
    pub min_holder_tokens: u64,
}

impl Default for Constraints {
    fn default() -> Self {
        Constraints {
            campaign_cap: 500 * 1_000_000,
            max_payout: 200 * 1_000_000,
            payouts_per_hour: 4,
            min_bid_bps: 2_000,
            min_holder_tokens: 100 * 1_000_000,
        }
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, PartialEq, Eq, Debug)]
pub struct Member {
    pub key: Pubkey,
    pub joined: i64,
}

#[account]
#[derive(InitSpace)]
pub struct Startup {
    pub id: u32,
    pub founder: Pubkey,
    pub mint: Pubkey,
    #[max_len(8)]
    pub symbol: String,
    #[max_len(32)]
    pub name: String,
    #[max_len(200)]
    pub pitch: String,
    /// The founder's claimed GitHub login and repository (owner/name); the evidence indexer checks them.
    #[max_len(39)]
    pub github: String,
    #[max_len(100)]
    pub repo: String,
    pub constraints: Constraints,
    /// True once the supply is minted to the curve and the mint authority is gone.
    pub open: bool,
    pub created: i64,

    // The market.
    /// Raw token units sold from the curve.
    pub circulating: u64,
    /// Micro-USDC held by the curve's reserve vault for buy-backs.
    pub reserve: u64,
    pub volume: u64,
    pub trades: u64,
    pub buyers: u32,

    // The marketing treasury (micro-USDC). Fees and forfeited bonds come in; it leaves only through claim_milestone.
    pub fees_in: u64,
    pub forfeited: u64,
    /// Free for new campaigns.
    pub available: u64,
    /// Promised to funded campaigns, not yet paid.
    pub committed: u64,
    pub paid: u64,
    /// Bid bonds held in the treasury vault until reveal (not the startup's money).
    pub bonds_held: u64,
    pub last_payout: i64,
    pub recent_payouts: [i64; RECENT_PAYOUTS],

    /// The holders' council: one holder, one vote.
    #[max_len(MAX_COUNCIL)]
    pub council: Vec<Member>,

    // The latest evidence bundle about the team, published by a scout (sha256 of the canonical JSON).
    pub evidence_hash: [u8; 32],
    #[max_len(120)]
    pub evidence_uri: String,
    pub evidence_ts: i64,

    pub bump: u8,
    pub reserve_bump: u8,
    pub treasury_bump: u8,
    pub supply_bump: u8,
}

impl Startup {
    pub fn is_member(&self, key: &Pubkey) -> Option<&Member> {
        self.council.iter().find(|m| m.key == *key)
    }
}

#[zero_copy]
#[derive(Default)]
pub struct Trade {
    pub trader: Pubkey,
    pub ts: i64,
    pub tokens: u64,
    /// Micro-USDC paid (buy) or received (sell), fee excluded.
    pub usdc: u64,
    pub fee: u64,
    /// Micro-USDC per whole token after the trade.
    pub price: u64,
    pub campaign: u32,
    /// 0 buy, 1 sell.
    pub kind: u8,
    pub _pad: [u8; 3],
}

/// The last TRADE_RING trades of a startup, so the price chart is read from the chain.
#[account(zero_copy)]
pub struct TradeRing {
    pub startup: Pubkey,
    pub head: u32,
    pub len: u32,
    pub trades: [Trade; TRADE_RING],
}

impl TradeRing {
    pub fn push(&mut self, t: Trade) {
        let i = self.head as usize % TRADE_RING;
        self.trades[i] = t;
        self.head = ((i + 1) % TRADE_RING) as u32;
        if (self.len as usize) < TRADE_RING {
            self.len += 1;
        }
    }
}

/// One wallet's history with one startup's token: how first-time buyers are told apart.
#[account]
#[derive(InitSpace)]
pub struct Buyer {
    pub startup: Pubkey,
    pub wallet: Pubkey,
    pub first_buy: i64,
    pub bought: u64,
    pub sold: u64,
    /// The campaign this buyer counted for, or NO_CAMPAIGN.
    pub campaign: u32,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, PartialEq, Eq, Debug)]
pub enum CreatorStatus {
    Applied,
    Admitted,
    Refused,
    Revoked,
}

#[account]
#[derive(InitSpace)]
pub struct Creator {
    pub wallet: Pubkey,
    #[max_len(24)]
    pub name: String,
    /// sha256 of the profile text the creator applied with.
    pub profile_hash: [u8; 32],
    /// sha256 of the scout's vetting report (the report itself is published offchain with its proof).
    pub report_hash: [u8; 32],
    pub status: CreatorStatus,
    pub applied: i64,
    pub won: u32,
    pub completed: u32,
    pub missed: u32,
    pub results: u32,
    pub paid_total: u64,
    pub payouts: u32,
    pub bump: u8,
}

/// Admitted creator names, for the lookalike check.
#[account]
#[derive(InitSpace)]
pub struct Registry {
    #[max_len(MAX_CREATORS, 24)]
    pub names: Vec<String>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, PartialEq, Eq, Debug)]
pub enum Phase {
    /// Sealed bids, then reveals.
    Bidding,
    /// The winner is known; the holders' council votes on funding it.
    Voting,
    /// Funded: results count, milestones pay.
    Running,
    Completed,
    /// Funded but missed its deadline: the unpaid part went back to the treasury.
    Expired,
    Rejected,
    /// No credible revealed bid.
    NoWinner,
}

#[account]
#[derive(InitSpace)]
pub struct Campaign {
    pub id: u32,
    pub startup: Pubkey,
    #[max_len(64)]
    pub title: String,
    #[max_len(280)]
    pub brief: String,
    /// New buyers wanted.
    pub target: u32,
    /// Micro-USDC.
    pub budget: u64,
    pub created: i64,
    pub commit_end: i64,
    pub reveal_end: i64,
    /// Seconds the campaign runs once funded.
    pub duration: i64,
    pub phase: Phase,
    pub bids: u8,
    pub revealed: u8,
    pub winner: Pubkey,
    pub price: u64,
    pub proposed: i64,
    pub council_size: u8,
    pub yes: u8,
    pub no: u8,
    #[max_len(MAX_COUNCIL)]
    pub voters: Vec<Pubkey>,
    pub funded: i64,
    pub deadline: i64,
    pub results: u32,
    pub paid: u64,
    pub milestones_paid: u8,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Bid {
    pub campaign: u32,
    pub creator: Pubkey,
    pub hash: [u8; 32],
    pub committed: i64,
    pub revealed: bool,
    pub price: u64,
    pub pitch_hash: [u8; 32],
    pub credible: bool,
    pub bond: u64,
    pub bump: u8,
}

pub const KIND_PAYOUT: u8 = 0;
pub const KIND_ADMISSION: u8 = 1;

/// One spend-policy or admission decision, kept forever.
#[account]
#[derive(InitSpace)]
pub struct AuditEntry {
    pub index: u64,
    pub ts: i64,
    pub kind: u8,
    pub startup: Pubkey,
    pub campaign: u32,
    pub milestone: u8,
    pub payee: Pubkey,
    pub amount: u64,
    pub outcome: u8,
    pub flags: u8,
}
