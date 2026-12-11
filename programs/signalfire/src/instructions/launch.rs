use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use anchor_spl::token_2022::spl_token_2022::instruction::AuthorityType;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{
    mint_to, set_authority, spl_pod::optional_keys::OptionalNonZeroPubkey,
    spl_token_metadata_interface::state::TokenMetadata, token_metadata_initialize, Mint, MintTo, SetAuthority,
    TokenAccount, TokenInterface, TokenMetadataInitialize,
};

use crate::curve::{DECIMALS, SUPPLY};
use crate::errors::SfError;
use crate::rules::valid_symbol;
use crate::state::*;

#[derive(Accounts)]
#[instruction(symbol: String)]
pub struct LaunchStartup<'info> {
    #[account(mut)]
    pub founder: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(init, payer = founder, space = 8 + Startup::INIT_SPACE, seeds = [b"startup", symbol.as_bytes()], bump)]
    pub startup: Box<Account<'info, Startup>>,
    /// The attention token: Token-2022 with its metadata on the mint. No freeze authority; the mint authority is
    /// removed in open_market once the whole supply sits on the curve.
    #[account(
        init,
        payer = founder,
        seeds = [b"mint", startup.key().as_ref()],
        bump,
        mint::decimals = DECIMALS,
        mint::authority = startup,
        mint::token_program = token_program,
        extensions::metadata_pointer::authority = startup,
        extensions::metadata_pointer::metadata_address = mint,
    )]
    pub mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(init, payer = founder, space = 8 + std::mem::size_of::<TradeRing>(), seeds = [b"trades", startup.key().as_ref()], bump)]
    pub trades: AccountLoader<'info, TradeRing>,
    pub token_program: Program<'info, Token2022>,
    pub system_program: Program<'info, System>,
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
    require!(valid_symbol(&symbol), SfError::BadSymbol);
    require!(!name.is_empty() && name.len() <= 32, SfError::TooLong);
    require!(pitch.len() <= 200 && uri.len() <= 120 && github.len() <= 39 && repo.len() <= 100, SfError::TooLong);
    require!(!council.is_empty() && council.len() <= 8, SfError::BadCouncil);
    let constraints = constraints.unwrap_or_default();
    check_constraints(&constraints)?;
    let now = Clock::get()?.unix_timestamp;

    let config = &mut ctx.accounts.config;
    let startup_key = ctx.accounts.startup.key();
    let s = &mut ctx.accounts.startup;
    s.id = config.startups;
    config.startups += 1;
    s.founder = ctx.accounts.founder.key();
    s.mint = ctx.accounts.mint.key();
    s.symbol = symbol.clone();
    s.name = name.clone();
    s.pitch = pitch;
    s.github = github;
    s.repo = repo;
    s.constraints = constraints;
    s.open = false;
    s.created = now;
    let mut members: Vec<Member> = vec![];
    for key in council {
        require!(!members.iter().any(|m| m.key == key), SfError::BadCouncil);
        members.push(Member { key, joined: now });
    }
    s.council = members;
    s.bump = ctx.bumps.startup;

    let mut ring = ctx.accounts.trades.load_init()?;
    ring.startup = startup_key;

    // The token's name says what it is not.
    let token_name = format!("{name} (not equity)");
    let meta = TokenMetadata {
        update_authority: OptionalNonZeroPubkey::try_from(Some(startup_key))?,
        mint: ctx.accounts.mint.key(),
        name: token_name.clone(),
        symbol: symbol.clone(),
        uri: uri.clone(),
        additional_metadata: vec![],
    };
    let extra = meta.tlv_size_of()?;
    let mint_info = ctx.accounts.mint.to_account_info();
    let needed = Rent::get()?.minimum_balance(mint_info.data_len() + extra);
    let top_up = needed.saturating_sub(mint_info.lamports());
    if top_up > 0 {
        transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer { from: ctx.accounts.founder.to_account_info(), to: mint_info.clone() },
            ),
            top_up,
        )?;
    }
    let seed_symbol = symbol.clone();
    let bump = [s.bump];
    let seeds: &[&[u8]] = &[b"startup", seed_symbol.as_bytes(), &bump];
    token_metadata_initialize(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            TokenMetadataInitialize {
                program_id: ctx.accounts.token_program.to_account_info(),
                mint: mint_info.clone(),
                metadata: mint_info,
                mint_authority: s.to_account_info(),
                update_authority: s.to_account_info(),
            },
            &[seeds],
        ),
        token_name,
        symbol,
        uri,
    )?;
    Ok(())
}

pub fn check_constraints(c: &Constraints) -> Result<()> {
    require!(
        c.campaign_cap > 0
            && c.campaign_cap <= LIMIT_CAMPAIGN_CAP
            && c.max_payout > 0
            && c.max_payout <= c.campaign_cap
            && (1..=LIMIT_PAYOUTS_PER_HOUR).contains(&c.payouts_per_hour)
            && c.min_bid_bps <= 9_000
            && c.min_holder_tokens > 0
            && (c.min_holder_tokens as u128) <= SUPPLY / 100,
        SfError::BadConstraints
    );
    Ok(())
}

#[derive(Accounts)]
pub struct OpenMarket<'info> {
    #[account(mut)]
    pub founder: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, has_one = founder @ SfError::NotFounder, has_one = mint @ SfError::WrongMint)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mut, mint::token_program = token_program)]
    pub mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(address = config.quote_mint @ SfError::WrongMint, mint::token_program = quote_token_program)]
    pub quote_mint: Box<InterfaceAccount<'info, Mint>>,
    /// The curve's unsold tokens.
    #[account(
        init, payer = founder, seeds = [b"supply", startup.key().as_ref()], bump,
        token::mint = mint, token::authority = startup, token::token_program = token_program,
    )]
    pub supply: Box<InterfaceAccount<'info, TokenAccount>>,
    /// The curve's USDC reserve: always enough to buy back every token in circulation.
    #[account(
        init, payer = founder, seeds = [b"reserve", startup.key().as_ref()], bump,
        token::mint = quote_mint, token::authority = startup, token::token_program = quote_token_program,
    )]
    pub reserve: Box<InterfaceAccount<'info, TokenAccount>>,
    /// The marketing treasury. Its only way out is claim_milestone.
    #[account(
        init, payer = founder, seeds = [b"treasury", startup.key().as_ref()], bump,
        token::mint = quote_mint, token::authority = startup, token::token_program = quote_token_program,
    )]
    pub treasury: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Program<'info, Token2022>,
    pub quote_token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn open_market(ctx: Context<OpenMarket>) -> Result<()> {
    let s = &mut ctx.accounts.startup;
    require!(!s.open, SfError::AlreadyOpen);
    s.supply_bump = ctx.bumps.supply;
    s.reserve_bump = ctx.bumps.reserve;
    s.treasury_bump = ctx.bumps.treasury;
    let symbol = s.symbol.clone();
    let seeds: &[&[u8]] = &[b"startup", symbol.as_bytes(), &[s.bump]];
    mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.supply.to_account_info(),
                authority: s.to_account_info(),
            },
            &[seeds],
        ),
        SUPPLY as u64,
    )?;
    // No more tokens, ever. Founders get none: the whole supply is on the curve.
    set_authority(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            SetAuthority { current_authority: s.to_account_info(), account_or_mint: ctx.accounts.mint.to_account_info() },
            &[seeds],
        ),
        AuthorityType::MintTokens,
        None,
    )?;
    s.open = true;
    Ok(())
}

#[derive(Accounts)]
pub struct SetConstraints<'info> {
    pub founder: Signer<'info>,
    #[account(mut, has_one = founder @ SfError::NotFounder)]
    pub startup: Account<'info, Startup>,
}

/// Founders set limits only. Nothing here moves money.
pub fn set_constraints(ctx: Context<SetConstraints>, constraints: Constraints) -> Result<()> {
    check_constraints(&constraints)?;
    ctx.accounts.startup.constraints = constraints;
    Ok(())
}
