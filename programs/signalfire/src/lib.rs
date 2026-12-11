//! Signalfire: a startup's attention token trades on a bonding curve against USDC. Every trade pays a 2% fee that
//! can only land in the startup's marketing treasury, and the treasury can only pay vetted creators, milestone by
//! milestone, for campaigns its holders voted to fund. The token is not equity.
#![allow(unexpected_cfgs)]
#![allow(clippy::result_large_err)]
#![allow(ambiguous_glob_reexports)]

use anchor_lang::prelude::*;

pub mod curve;
pub mod errors;
pub mod instructions;
pub mod rules;
pub mod state;

#[cfg(test)]
mod tests;

pub use instructions::*;
pub use state::Constraints;

declare_id!("BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF");

#[program]
pub mod signalfire {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        instructions::admin::initialize(ctx)
    }

    pub fn set_scout(ctx: Context<AdminOnly>, scout: Pubkey, enabled: bool) -> Result<()> {
        instructions::admin::set_scout(ctx, scout, enabled)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn launch_startup(
        ctx: Context<LaunchStartup>,
        symbol: String,
        name: String,
        pitch: String,
        uri: String,
        github: String,
        repo: String,
        council: Vec<Pubkey>,
        constraints: Option<Constraints>,
    ) -> Result<()> {
        instructions::launch::launch_startup(ctx, symbol, name, pitch, uri, github, repo, council, constraints)
    }

    pub fn open_market(ctx: Context<OpenMarket>) -> Result<()> {
        instructions::launch::open_market(ctx)
    }

    pub fn set_constraints(ctx: Context<SetConstraints>, constraints: Constraints) -> Result<()> {
        instructions::launch::set_constraints(ctx, constraints)
    }

    pub fn buy(ctx: Context<Market>, usdc_in: u64, min_tokens_out: u64, ref_campaign: Option<u32>) -> Result<()> {
        instructions::market::buy(ctx, usdc_in, min_tokens_out, ref_campaign)
    }

    pub fn sell(ctx: Context<Market>, tokens: u64, min_usdc_out: u64) -> Result<()> {
        instructions::market::sell(ctx, tokens, min_usdc_out)
    }

    pub fn apply_creator(ctx: Context<ApplyCreator>, name: String, profile_hash: [u8; 32]) -> Result<()> {
        instructions::creators::apply_creator(ctx, name, profile_hash)
    }

    pub fn vet_creator(ctx: Context<VetCreator>, report_hash: [u8; 32]) -> Result<()> {
        instructions::creators::vet_creator(ctx, report_hash)
    }

    pub fn revoke_creator(ctx: Context<RevokeCreator>) -> Result<()> {
        instructions::creators::revoke_creator(ctx)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_campaign(
        ctx: Context<CreateCampaign>,
        title: String,
        brief: String,
        target: u32,
        budget: u64,
        commit_secs: i64,
        reveal_secs: i64,
        duration_secs: i64,
    ) -> Result<()> {
        instructions::campaigns::create_campaign(ctx, title, brief, target, budget, commit_secs, reveal_secs, duration_secs)
    }

    pub fn commit_bid(ctx: Context<BidAccounts>, hash: [u8; 32]) -> Result<()> {
        instructions::campaigns::commit_bid(ctx, hash)
    }

    pub fn reveal_bid(ctx: Context<BidAccounts>, price: u64, pitch_hash: [u8; 32], salt: String) -> Result<()> {
        instructions::campaigns::reveal_bid(ctx, price, pitch_hash, salt)
    }

    pub fn settle_auction<'info>(ctx: Context<'_, '_, 'info, 'info, Settle<'info>>) -> Result<()> {
        instructions::campaigns::settle_auction(ctx)
    }

    pub fn vote(ctx: Context<Vote>, approve: bool) -> Result<()> {
        instructions::campaigns::vote(ctx, approve)
    }

    pub fn expire_campaign(ctx: Context<Expire>) -> Result<()> {
        instructions::campaigns::expire_campaign(ctx)
    }

    pub fn claim_milestone(ctx: Context<ClaimMilestone>) -> Result<()> {
        instructions::payouts::claim_milestone(ctx)
    }

    pub fn join_holders(ctx: Context<JoinHolders>) -> Result<()> {
        instructions::council::join_holders(ctx)
    }

    pub fn prune_holder(ctx: Context<PruneHolder>, member: Pubkey) -> Result<()> {
        instructions::council::prune_holder(ctx, member)
    }

    pub fn publish_evidence(ctx: Context<PublishEvidence>, hash: [u8; 32], uri: String) -> Result<()> {
        instructions::evidence::publish_evidence(ctx, hash, uri)
    }

    pub fn set_links(ctx: Context<SetLinks>, github: String, repo: String) -> Result<()> {
        instructions::evidence::set_links(ctx, github, repo)
    }
}
