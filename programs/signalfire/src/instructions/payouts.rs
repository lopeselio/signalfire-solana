use anchor_lang::prelude::*;
use anchor_spl::token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::errors::SfError;
use crate::rules::*;
use crate::state::*;

#[derive(Accounts)]
pub struct ClaimMilestone<'info> {
    /// Anyone may crank a payout; they pay the rent of the audit entry.
    #[account(mut)]
    pub cranker: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, address = campaign.startup @ SfError::WrongCampaign)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mut)]
    pub campaign: Box<Account<'info, Campaign>>,
    #[account(mut, seeds = [b"creator", campaign.winner.as_ref()], bump = creator.bump)]
    pub creator: Box<Account<'info, Creator>>,
    #[account(address = config.quote_mint @ SfError::WrongMint, mint::token_program = quote_token_program)]
    pub quote_mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(mut, seeds = [b"treasury", startup.key().as_ref()], bump = startup.treasury_bump)]
    pub treasury: Box<InterfaceAccount<'info, TokenAccount>>,
    /// The winner's USDC account: the payee allowlist is exactly one wallet, the campaign's winner.
    #[account(
        mut,
        token::mint = quote_mint, token::authority = campaign.winner, token::token_program = quote_token_program,
    )]
    pub payee: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(init, payer = cranker, space = 8 + AuditEntry::INIT_SPACE, seeds = [b"audit", config.audit_len.to_le_bytes().as_ref()], bump)]
    pub audit: Box<Account<'info, AuditEntry>>,
    pub quote_token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

/// The treasury's only way out. Pays the next unlocked milestone (a third of the winning price) to the winner, in
/// USDC, if the spend policy allows it; otherwise holds it. Either way the decision is written to the audit log.
pub fn claim_milestone(mut ctx: Context<ClaimMilestone>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let a = &mut ctx.accounts;
    let c = &mut a.campaign;
    require!(c.phase == Phase::Running, SfError::WrongPhase);
    require!(a.creator.status == CreatorStatus::Admitted, SfError::NotAdmitted);
    let k = c.milestones_paid + 1;
    require!(k <= unlocked(c.target, c.results), SfError::NothingUnlocked);
    let amount = milestone_amount(c.price, k);
    let s = &mut a.startup;
    let (outcome, flags) = evaluate_payout(&PayoutCheck {
        amount,
        price: c.price,
        paid_so_far: c.paid,
        max_payout: s.constraints.max_payout,
        payouts_per_hour: s.constraints.payouts_per_hour,
        recent: &s.recent_payouts,
        last_payout: s.last_payout,
        now,
        prior_payouts_to_payee: a.creator.payouts,
    });

    if outcome == OUTCOME_PAID {
        let symbol = s.symbol.clone();
        let bump = [s.bump];
        let seeds: &[&[u8]] = &[b"startup", symbol.as_bytes(), &bump];
        transfer_checked(
            CpiContext::new_with_signer(
                a.quote_token_program.to_account_info(),
                TransferChecked {
                    from: a.treasury.to_account_info(),
                    mint: a.quote_mint.to_account_info(),
                    to: a.payee.to_account_info(),
                    authority: s.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            a.quote_mint.decimals,
        )?;
        s.committed -= amount;
        s.paid += amount;
        let oldest = (0..RECENT_PAYOUTS).min_by_key(|i| s.recent_payouts[*i]).unwrap_or(0);
        s.recent_payouts[oldest] = now;
        s.last_payout = now;
        c.paid += amount;
        c.milestones_paid = k;
        let cr = &mut a.creator;
        cr.paid_total += amount;
        cr.payouts += 1;
        if k == MILESTONES {
            c.phase = Phase::Completed;
            cr.completed += 1;
            cr.results += c.results;
        }
    }

    let config = &mut a.config;
    let e = &mut a.audit;
    e.index = config.audit_len;
    config.audit_len += 1;
    e.ts = now;
    e.kind = KIND_PAYOUT;
    e.startup = s.key();
    e.campaign = c.id;
    e.milestone = k;
    e.payee = c.winner;
    e.amount = amount;
    e.outcome = outcome;
    e.flags = flags;
    emit!(PayoutDecided { campaign: c.id, milestone: k, amount, outcome, flags });
    Ok(())
}

#[event]
pub struct PayoutDecided {
    pub campaign: u32,
    pub milestone: u8,
    pub amount: u64,
    pub outcome: u8,
    pub flags: u8,
}
