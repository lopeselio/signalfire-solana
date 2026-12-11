use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::curve::{self, DECIMALS, MAX_BUY, SUPPLY};
use crate::errors::SfError;
use crate::rules::MIN_ATTRIB;
use crate::state::*;

#[derive(Accounts)]
pub struct Market<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, has_one = mint @ SfError::WrongMint)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mint::token_program = token_program)]
    pub mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(address = config.quote_mint @ SfError::WrongMint, mint::token_program = quote_token_program)]
    pub quote_mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(mut, seeds = [b"supply", startup.key().as_ref()], bump = startup.supply_bump)]
    pub supply: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [b"reserve", startup.key().as_ref()], bump = startup.reserve_bump)]
    pub reserve: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [b"treasury", startup.key().as_ref()], bump = startup.treasury_bump)]
    pub treasury: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, token::mint = quote_mint, token::authority = trader, token::token_program = quote_token_program)]
    pub trader_quote: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        init_if_needed, payer = trader,
        associated_token::mint = mint, associated_token::authority = trader, associated_token::token_program = token_program,
    )]
    pub trader_tokens: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        init_if_needed, payer = trader, space = 8 + Buyer::INIT_SPACE,
        seeds = [b"buyer", startup.key().as_ref(), trader.key().as_ref()], bump,
    )]
    pub record: Box<Account<'info, Buyer>>,
    #[account(mut, seeds = [b"trades", startup.key().as_ref()], bump)]
    pub trades: AccountLoader<'info, TradeRing>,
    /// The campaign whose referral link the buyer came through, if any.
    #[account(mut)]
    pub campaign: Option<Box<Account<'info, Campaign>>>,
    pub token_program: Program<'info, Token2022>,
    pub quote_token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

impl<'info> Market<'info> {
    fn quote_transfer(&self, from: AccountInfo<'info>, to: AccountInfo<'info>, authority: AccountInfo<'info>, amount: u64, seeds: &[&[u8]]) -> Result<()> {
        if amount == 0 {
            return Ok(());
        }
        let accounts = TransferChecked { from, mint: self.quote_mint.to_account_info(), to, authority };
        let program = self.quote_token_program.to_account_info();
        let ctx = if seeds.is_empty() { CpiContext::new(program, accounts) } else { CpiContext::new_with_signer(program, accounts, std::slice::from_ref(&seeds)) };
        transfer_checked(ctx, amount, self.quote_mint.decimals)
    }

    fn token_transfer(&self, from: AccountInfo<'info>, to: AccountInfo<'info>, authority: AccountInfo<'info>, amount: u64, seeds: &[&[u8]]) -> Result<()> {
        let accounts = TransferChecked { from, mint: self.mint.to_account_info(), to, authority };
        let program = self.token_program.to_account_info();
        let ctx = if seeds.is_empty() { CpiContext::new(program, accounts) } else { CpiContext::new_with_signer(program, accounts, std::slice::from_ref(&seeds)) };
        transfer_checked(ctx, amount, DECIMALS)
    }

    fn init_record(&mut self, bump: u8) {
        let r = &mut self.record;
        if r.wallet == Pubkey::default() {
            r.startup = self.startup.key();
            r.wallet = self.trader.key();
            r.campaign = NO_CAMPAIGN;
            r.bump = bump;
        }
    }
}

/// Spend `usdc_in` micro-USDC: 2% to the marketing treasury, the rest buys tokens up the curve.
pub fn buy(mut ctx: Context<Market>, usdc_in: u64, min_tokens_out: u64, ref_campaign: Option<u32>) -> Result<()> {
    let a = &mut ctx.accounts;
    require!(a.startup.open, SfError::NotOpen);
    require!(usdc_in > 0 && (usdc_in as u128) <= MAX_BUY, SfError::BadAmount);
    let x0 = a.startup.circulating as u128;
    require!(x0 < SUPPLY, SfError::SoldOut);
    let q = curve::quote_buy(x0, usdc_in as u128);
    require!(q.tokens > 0, SfError::BadAmount);
    require!(q.tokens >= min_tokens_out as u128, SfError::Slippage);
    let (cost, fee, tokens) = (q.cost as u64, q.fee as u64, q.tokens as u64);
    let now = Clock::get()?.unix_timestamp;

    let trader = a.trader.to_account_info();
    a.quote_transfer(a.trader_quote.to_account_info(), a.reserve.to_account_info(), trader.clone(), cost, &[])?;
    a.quote_transfer(a.trader_quote.to_account_info(), a.treasury.to_account_info(), trader, fee, &[])?;
    let symbol = a.startup.symbol.clone();
    let bump = [a.startup.bump];
    let seeds: &[&[u8]] = &[b"startup", symbol.as_bytes(), &bump];
    a.token_transfer(a.supply.to_account_info(), a.trader_tokens.to_account_info(), a.startup.to_account_info(), tokens, seeds)?;

    a.init_record(ctx.bumps.record);
    let first = a.record.first_buy == 0;
    if first {
        a.record.first_buy = now;
        a.startup.buyers += 1;
    }
    a.record.bought += tokens;

    // Attribution: a first-time buyer of this token, spending at least 1 USDC, through a running campaign's link,
    // who is not the campaign's own creator.
    let mut credited = NO_CAMPAIGN;
    if let (Some(id), Some(c)) = (ref_campaign, a.campaign.as_mut()) {
        require!(c.id == id && c.startup == a.startup.key(), SfError::WrongCampaign);
        if first && usdc_in >= MIN_ATTRIB && c.phase == Phase::Running && now <= c.deadline && c.winner != a.trader.key() {
            c.results += 1;
            a.record.campaign = id;
            credited = id;
        }
    }

    let s = &mut a.startup;
    s.circulating += tokens;
    s.reserve += cost;
    s.fees_in += fee;
    s.available += fee;
    s.volume += cost;
    s.trades += 1;
    a.trades.load_mut()?.push(Trade {
        trader: a.trader.key(),
        ts: now,
        tokens,
        usdc: cost,
        fee,
        price: curve::price_per_token(s.circulating as u128) as u64,
        campaign: credited,
        kind: 0,
        _pad: [0; 3],
    });
    emit!(Traded { startup: s.key(), trader: a.trader.key(), buy: true, tokens, usdc: cost, fee, campaign: credited });
    Ok(())
}

/// Sell `tokens` back to the curve; 2% of the proceeds goes to the marketing treasury.
pub fn sell(mut ctx: Context<Market>, tokens: u64, min_usdc_out: u64) -> Result<()> {
    let a = &mut ctx.accounts;
    require!(a.startup.open, SfError::NotOpen);
    let x0 = a.startup.circulating as u128;
    require!(tokens > 0 && (tokens as u128) <= x0, SfError::BadAmount);
    let q = curve::quote_sell(x0, tokens as u128);
    require!(q.out >= min_usdc_out as u128, SfError::Slippage);
    let (proceeds, fee, out) = (q.proceeds as u64, q.fee as u64, q.out as u64);
    require!(proceeds <= a.startup.reserve, SfError::Overflow);
    let now = Clock::get()?.unix_timestamp;

    a.token_transfer(a.trader_tokens.to_account_info(), a.supply.to_account_info(), a.trader.to_account_info(), tokens, &[])?;
    let symbol = a.startup.symbol.clone();
    let bump = [a.startup.bump];
    let seeds: &[&[u8]] = &[b"startup", symbol.as_bytes(), &bump];
    let authority = a.startup.to_account_info();
    a.quote_transfer(a.reserve.to_account_info(), a.trader_quote.to_account_info(), authority.clone(), out, seeds)?;
    a.quote_transfer(a.reserve.to_account_info(), a.treasury.to_account_info(), authority, fee, seeds)?;

    a.init_record(ctx.bumps.record);
    a.record.sold += tokens;
    let s = &mut a.startup;
    s.circulating -= tokens;
    s.reserve -= proceeds;
    s.fees_in += fee;
    s.available += fee;
    s.volume += proceeds;
    s.trades += 1;
    a.trades.load_mut()?.push(Trade {
        trader: a.trader.key(),
        ts: now,
        tokens,
        usdc: out,
        fee,
        price: curve::price_per_token(s.circulating as u128) as u64,
        campaign: NO_CAMPAIGN,
        kind: 1,
        _pad: [0; 3],
    });
    emit!(Traded { startup: s.key(), trader: a.trader.key(), buy: false, tokens, usdc: out, fee, campaign: NO_CAMPAIGN });
    Ok(())
}

#[event]
pub struct Traded {
    pub startup: Pubkey,
    pub trader: Pubkey,
    pub buy: bool,
    pub tokens: u64,
    pub usdc: u64,
    pub fee: u64,
    pub campaign: u32,
}
