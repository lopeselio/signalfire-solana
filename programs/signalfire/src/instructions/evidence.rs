use anchor_lang::prelude::*;

use crate::errors::SfError;
use crate::state::*;

#[derive(Accounts)]
pub struct PublishEvidence<'info> {
    pub scout: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, constraint = config.scouts.contains(&scout.key()) @ SfError::NotScout)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub startup: Account<'info, Startup>,
}

/// A scout pins the latest evidence bundle about the team: sha256 of its canonical JSON and where to fetch it.
/// Anyone can fetch the bundle, hash it and compare; every item in it links to its source.
pub fn publish_evidence(ctx: Context<PublishEvidence>, hash: [u8; 32], uri: String) -> Result<()> {
    require!(uri.len() <= 120, SfError::TooLong);
    let s = &mut ctx.accounts.startup;
    s.evidence_hash = hash;
    s.evidence_uri = uri;
    s.evidence_ts = Clock::get()?.unix_timestamp;
    Ok(())
}

#[derive(Accounts)]
pub struct SetLinks<'info> {
    pub founder: Signer<'info>,
    #[account(mut, has_one = founder @ SfError::NotFounder)]
    pub startup: Account<'info, Startup>,
}

/// The founder's claimed GitHub login and repository. A claim only: the indexer checks the repository links back.
pub fn set_links(ctx: Context<SetLinks>, github: String, repo: String) -> Result<()> {
    require!(github.len() <= 39 && repo.len() <= 100, SfError::TooLong);
    let s = &mut ctx.accounts.startup;
    s.github = github;
    s.repo = repo;
    Ok(())
}
