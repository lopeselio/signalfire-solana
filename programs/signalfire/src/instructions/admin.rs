use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;

use crate::errors::SfError;
use crate::program::Signalfire;
use crate::state::*;

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(init, payer = admin, space = 8 + Registry::INIT_SPACE, seeds = [b"registry"], bump)]
    pub registry: Account<'info, Registry>,
    pub quote_mint: InterfaceAccount<'info, Mint>,
    /// Only the program's upgrade authority may initialize, so nobody can front-run the deploy.
    #[account(constraint = program.programdata_address()? == Some(program_data.key()) @ SfError::NotAdmin)]
    pub program: Program<'info, Signalfire>,
    #[account(constraint = program_data.upgrade_authority_address == Some(admin.key()) @ SfError::NotAdmin)]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.quote_mint = ctx.accounts.quote_mint.key();
    config.scouts = vec![];
    config.startups = 0;
    config.campaigns = 0;
    config.audit_len = 0;
    config.bump = ctx.bumps.config;
    ctx.accounts.registry.names = vec![];
    Ok(())
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin @ SfError::NotAdmin)]
    pub config: Account<'info, Config>,
}

pub fn set_scout(ctx: Context<AdminOnly>, scout: Pubkey, enabled: bool) -> Result<()> {
    let scouts = &mut ctx.accounts.config.scouts;
    scouts.retain(|s| *s != scout);
    if enabled {
        require!(scouts.len() < MAX_SCOUTS, SfError::TooLong);
        scouts.push(scout);
    }
    Ok(())
}
