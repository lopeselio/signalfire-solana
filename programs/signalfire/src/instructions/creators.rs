use anchor_lang::prelude::*;

use crate::errors::SfError;
use crate::rules::*;
use crate::state::*;

#[derive(Accounts)]
pub struct ApplyCreator<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,
    #[account(init, payer = wallet, space = 8 + Creator::INIT_SPACE, seeds = [b"creator", wallet.key().as_ref()], bump)]
    pub creator: Account<'info, Creator>,
    pub system_program: Program<'info, System>,
}

/// A person or an AI creator agent asks to join. The profile stays offchain; only its hash is kept here.
pub fn apply_creator(ctx: Context<ApplyCreator>, name: String, profile_hash: [u8; 32]) -> Result<()> {
    require!(valid_name(&name), SfError::BadName);
    let c = &mut ctx.accounts.creator;
    c.wallet = ctx.accounts.wallet.key();
    c.name = name;
    c.profile_hash = profile_hash;
    c.status = CreatorStatus::Applied;
    c.applied = Clock::get()?.unix_timestamp;
    c.bump = ctx.bumps.creator;
    Ok(())
}

#[derive(Accounts)]
pub struct VetCreator<'info> {
    #[account(mut)]
    pub scout: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, constraint = config.scouts.contains(&scout.key()) @ SfError::NotScout)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [b"registry"], bump)]
    pub registry: Box<Account<'info, Registry>>,
    #[account(mut, seeds = [b"creator", creator.wallet.as_ref()], bump = creator.bump)]
    pub creator: Box<Account<'info, Creator>>,
    #[account(init, payer = scout, space = 8 + AuditEntry::INIT_SPACE, seeds = [b"audit", config.audit_len.to_le_bytes().as_ref()], bump)]
    pub audit: Box<Account<'info, AuditEntry>>,
    pub system_program: Program<'info, System>,
}

/// The scout files its report (hash only). Admission itself is a rule, not the model's call: the name must be free
/// and must not imitate an admitted creator.
pub fn vet_creator(ctx: Context<VetCreator>, report_hash: [u8; 32]) -> Result<()> {
    let c = &mut ctx.accounts.creator;
    require!(c.status == CreatorStatus::Applied, SfError::NotApplied);
    let names = &mut ctx.accounts.registry.names;
    require!(!names.contains(&c.name), SfError::NameTaken);
    let lookalike = names.iter().any(|n| is_lookalike(&c.name, n));
    c.report_hash = report_hash;
    let outcome = if lookalike {
        c.status = CreatorStatus::Refused;
        OUTCOME_REFUSED
    } else {
        require!(names.len() < MAX_CREATORS, SfError::RegistryFull);
        names.push(c.name.clone());
        c.status = CreatorStatus::Admitted;
        OUTCOME_ADMITTED
    };
    let config = &mut ctx.accounts.config;
    let e = &mut ctx.accounts.audit;
    e.index = config.audit_len;
    config.audit_len += 1;
    e.ts = Clock::get()?.unix_timestamp;
    e.kind = KIND_ADMISSION;
    e.startup = Pubkey::default();
    e.campaign = NO_CAMPAIGN;
    e.payee = c.wallet;
    e.outcome = outcome;
    e.flags = if lookalike { FLAG_LOOKALIKE } else { 0 };
    Ok(())
}

#[derive(Accounts)]
pub struct RevokeCreator<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin @ SfError::NotAdmin)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"registry"], bump)]
    pub registry: Account<'info, Registry>,
    #[account(mut, seeds = [b"creator", creator.wallet.as_ref()], bump = creator.bump)]
    pub creator: Account<'info, Creator>,
}

/// A revoked creator can't bid and can't be paid, and its wallet can never apply again (its creator account stays).
/// Its name leaves the registry: otherwise an impostor admitted first would lock the real creator out for good. If
/// someone else applies under that name later, the lookalike rule still compares it with every admitted name.
pub fn revoke_creator(ctx: Context<RevokeCreator>) -> Result<()> {
    let c = &mut ctx.accounts.creator;
    if c.status == CreatorStatus::Admitted {
        ctx.accounts.registry.names.retain(|n| n != &c.name);
    }
    c.status = CreatorStatus::Revoked;
    Ok(())
}
