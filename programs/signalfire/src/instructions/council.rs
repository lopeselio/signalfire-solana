use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address_with_program_id;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::TokenAccount;

use crate::errors::SfError;
use crate::state::*;

#[derive(Accounts)]
pub struct JoinHolders<'info> {
    pub holder: Signer<'info>,
    #[account(mut)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(
        associated_token::mint = startup.mint, associated_token::authority = holder,
        associated_token::token_program = token_program,
    )]
    pub holder_tokens: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Program<'info, Token2022>,
}

/// Anyone holding at least the startup's minimum joins the council. One holder, one vote: buying more tokens buys no
/// more votes.
pub fn join_holders(ctx: Context<JoinHolders>) -> Result<()> {
    let s = &mut ctx.accounts.startup;
    let key = ctx.accounts.holder.key();
    require!(ctx.accounts.holder_tokens.amount >= s.constraints.min_holder_tokens, SfError::BelowMinimum);
    require!(s.is_member(&key).is_none(), SfError::AlreadyMember);
    require!(s.council.len() < MAX_COUNCIL, SfError::CouncilFull);
    s.council.push(Member { key, joined: Clock::get()?.unix_timestamp });
    Ok(())
}

#[derive(Accounts)]
#[instruction(member: Pubkey)]
pub struct PruneHolder<'info> {
    #[account(mut)]
    pub startup: Box<Account<'info, Startup>>,
    /// CHECK: the member's associated token account for the startup's token; read as zero if it doesn't exist.
    #[account(address = get_associated_token_address_with_program_id(&member, &startup.mint, &Token2022::id()))]
    pub member_tokens: UncheckedAccount<'info>,
}

/// Anyone may remove a member whose balance fell below the minimum.
pub fn prune_holder(ctx: Context<PruneHolder>, member: Pubkey) -> Result<()> {
    let info = ctx.accounts.member_tokens.to_account_info();
    let balance = if info.owner == &Token2022::id() && !info.data_is_empty() {
        let mut data: &[u8] = &info.try_borrow_data()?;
        TokenAccount::try_deserialize(&mut data)?.amount
    } else {
        0
    };
    let s = &mut ctx.accounts.startup;
    require!(s.is_member(&member).is_some(), SfError::NotMember);
    require!(balance < s.constraints.min_holder_tokens, SfError::StillHolds);
    s.council.retain(|m| m.key != member);
    Ok(())
}
