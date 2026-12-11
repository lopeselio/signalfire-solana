use anchor_lang::prelude::*;
use anchor_spl::token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::errors::SfError;
use crate::rules::*;
use crate::state::*;

#[derive(Accounts)]
pub struct CreateCampaign<'info> {
    #[account(mut)]
    pub founder: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(has_one = founder @ SfError::NotFounder)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(init, payer = founder, space = 8 + Campaign::INIT_SPACE, seeds = [b"campaign", config.campaigns.to_le_bytes().as_ref()], bump)]
    pub campaign: Box<Account<'info, Campaign>>,
    pub system_program: Program<'info, System>,
}

/// The founder posts a brief. The budget is only promised once the holders vote to fund the winning bid.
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
    let s = &ctx.accounts.startup;
    require!(s.open, SfError::NotOpen);
    require!(!title.is_empty() && title.len() <= 64 && brief.len() <= 280, SfError::TooLong);
    require!((1..=10_000).contains(&target), SfError::BadTarget);
    require!(budget > 0 && budget <= s.constraints.campaign_cap && budget <= s.available, SfError::OverBudget);
    let window = MIN_WINDOW_SECS..=MAX_WINDOW_SECS;
    require!(window.contains(&commit_secs) && window.contains(&reveal_secs) && window.contains(&duration_secs), SfError::BadWindow);
    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    let c = &mut ctx.accounts.campaign;
    c.id = config.campaigns;
    config.campaigns += 1;
    c.startup = s.key();
    c.title = title;
    c.brief = brief;
    c.target = target;
    c.budget = budget;
    c.created = now;
    c.commit_end = now + commit_secs;
    c.reveal_end = c.commit_end + reveal_secs;
    c.duration = duration_secs;
    c.phase = Phase::Bidding;
    c.voters = vec![];
    c.bump = ctx.bumps.campaign;
    Ok(())
}

#[derive(Accounts)]
pub struct BidAccounts<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(seeds = [b"creator", wallet.key().as_ref()], bump = creator.bump)]
    pub creator: Box<Account<'info, Creator>>,
    #[account(mut, address = campaign.startup @ SfError::WrongCampaign)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mut)]
    pub campaign: Box<Account<'info, Campaign>>,
    #[account(
        init_if_needed, payer = wallet, space = 8 + Bid::INIT_SPACE,
        seeds = [b"bid", campaign.id.to_le_bytes().as_ref(), wallet.key().as_ref()], bump,
    )]
    pub bid: Box<Account<'info, Bid>>,
    #[account(address = config.quote_mint @ SfError::WrongMint, mint::token_program = quote_token_program)]
    pub quote_mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(mut, token::mint = quote_mint, token::authority = wallet, token::token_program = quote_token_program)]
    pub wallet_quote: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [b"treasury", startup.key().as_ref()], bump = startup.treasury_bump)]
    pub treasury: Box<InterfaceAccount<'info, TokenAccount>>,
    pub quote_token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

/// Seal a bid: only its hash goes onchain, with a 0.5 USDC bond held in the treasury vault until the reveal.
pub fn commit_bid(mut ctx: Context<BidAccounts>, hash: [u8; 32]) -> Result<()> {
    let a = &mut ctx.accounts;
    require!(a.creator.status == CreatorStatus::Admitted, SfError::NotAdmitted);
    let now = Clock::get()?.unix_timestamp;
    require!(a.campaign.phase == Phase::Bidding, SfError::WrongPhase);
    require!(now < a.campaign.commit_end, SfError::TooLate);
    require!(a.bid.creator == Pubkey::default(), SfError::AlreadyRevealed);
    require!(a.campaign.bids < MAX_BIDS, SfError::TooManyBids);
    transfer_checked(
        CpiContext::new(
            a.quote_token_program.to_account_info(),
            TransferChecked {
                from: a.wallet_quote.to_account_info(),
                mint: a.quote_mint.to_account_info(),
                to: a.treasury.to_account_info(),
                authority: a.wallet.to_account_info(),
            },
        ),
        BID_BOND,
        a.quote_mint.decimals,
    )?;
    let b = &mut a.bid;
    b.campaign = a.campaign.id;
    b.creator = a.wallet.key();
    b.hash = hash;
    b.committed = now;
    b.bond = BID_BOND;
    b.bump = ctx.bumps.bid;
    a.campaign.bids += 1;
    a.startup.bonds_held += BID_BOND;
    Ok(())
}

/// Open the bid: price (micro-USDC), pitch hash and salt must hash to the sealed value. The bond comes back.
pub fn reveal_bid(mut ctx: Context<BidAccounts>, price: u64, pitch_hash: [u8; 32], salt: String) -> Result<()> {
    let a = &mut ctx.accounts;
    let now = Clock::get()?.unix_timestamp;
    require!(a.campaign.phase == Phase::Bidding, SfError::WrongPhase);
    require!(now >= a.campaign.commit_end, SfError::TooEarly);
    require!(now < a.campaign.reveal_end, SfError::TooLate);
    require!(a.bid.creator == a.wallet.key(), SfError::BadOpening);
    require!(!a.bid.revealed, SfError::AlreadyRevealed);
    require!(salt.len() <= 64, SfError::TooLong);
    let expect = bid_hash(a.campaign.id, &a.wallet.key().to_string(), price, &pitch_hash, &salt);
    require!(expect == a.bid.hash, SfError::BadOpening);

    let bond = a.bid.bond;
    let symbol = a.startup.symbol.clone();
    let bump = [a.startup.bump];
    let seeds: &[&[u8]] = &[b"startup", symbol.as_bytes(), &bump];
    transfer_checked(
        CpiContext::new_with_signer(
            a.quote_token_program.to_account_info(),
            TransferChecked {
                from: a.treasury.to_account_info(),
                mint: a.quote_mint.to_account_info(),
                to: a.wallet_quote.to_account_info(),
                authority: a.startup.to_account_info(),
            },
            &[seeds],
        ),
        bond,
        a.quote_mint.decimals,
    )?;
    a.startup.bonds_held -= bond;
    let b = &mut a.bid;
    b.bond = 0;
    b.revealed = true;
    b.price = price;
    b.pitch_hash = pitch_hash;
    b.credible = credible(price, a.campaign.budget, a.startup.constraints.min_bid_bps);
    a.campaign.revealed += 1;
    Ok(())
}

#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut, address = campaign.startup @ SfError::WrongCampaign)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mut)]
    pub campaign: Box<Account<'info, Campaign>>,
    // remaining_accounts: every bid of the campaign, each followed by its creator account.
}

/// Anyone may settle once reveals close. Unrevealed bonds go to the treasury. The winner is the lowest
/// price·10⁴/(10⁴+reputation) among credible revealed bids of admitted creators, ties to the earlier commit.
/// The holders' council then votes on funding it.
pub fn settle_auction<'info>(ctx: Context<'_, '_, 'info, 'info, Settle<'info>>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let c = &mut ctx.accounts.campaign;
    let s = &mut ctx.accounts.startup;
    require!(c.phase == Phase::Bidding, SfError::WrongPhase);
    require!(now >= c.reveal_end, SfError::TooEarly);
    let rest = ctx.remaining_accounts;
    require!(rest.len() == 2 * c.bids as usize, SfError::BadBidList);

    let mut seen: Vec<Pubkey> = vec![];
    let mut best: Option<(u128, i64, Pubkey, u64)> = None;
    for pair in rest.chunks(2) {
        let bid: Account<Bid> = Account::try_from(&pair[0])?;
        let creator: Account<Creator> = Account::try_from(&pair[1])?;
        require!(bid.campaign == c.id && creator.wallet == bid.creator, SfError::BadBidList);
        require!(!seen.contains(&bid.creator), SfError::BadBidList);
        seen.push(bid.creator);
        if !bid.revealed {
            s.bonds_held -= bid.bond;
            s.forfeited += bid.bond;
            s.available += bid.bond;
            continue;
        }
        if !bid.credible || creator.status != CreatorStatus::Admitted {
            continue;
        }
        let sc = score(bid.price, rep_bps(creator.completed, creator.missed));
        let better = match best {
            None => true,
            Some((bs, bt, bk, _)) => (sc, bid.committed, bid.creator.to_bytes()) < (bs, bt, bk.to_bytes()),
        };
        if better {
            best = Some((sc, bid.committed, bid.creator, bid.price));
        }
    }
    match best {
        None => c.phase = Phase::NoWinner,
        Some((_, _, winner, price)) => {
            c.phase = Phase::Voting;
            c.winner = winner;
            c.price = price;
            c.proposed = now;
            c.council_size = s.council.len() as u8;
        }
    }
    Ok(())
}

#[derive(Accounts)]
pub struct Vote<'info> {
    pub voter: Signer<'info>,
    #[account(mut, address = campaign.startup @ SfError::WrongCampaign)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mut)]
    pub campaign: Box<Account<'info, Campaign>>,
    #[account(mut, seeds = [b"creator", campaign.winner.as_ref()], bump = creator.bump)]
    pub creator: Box<Account<'info, Creator>>,
}

/// One council member, one vote. A majority of the council at proposal time funds the campaign: its price moves
/// from the treasury's free balance to "committed", and results start to count.
pub fn vote(ctx: Context<Vote>, approve: bool) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let c = &mut ctx.accounts.campaign;
    let s = &mut ctx.accounts.startup;
    let voter = ctx.accounts.voter.key();
    require!(c.phase == Phase::Voting, SfError::WrongPhase);
    require!(now <= c.proposed + VOTE_WINDOW_SECS, SfError::TooLate);
    let m = s.is_member(&voter).ok_or(SfError::NotVoter)?;
    require!(m.joined < c.proposed, SfError::NotVoter);
    require!(!c.voters.contains(&voter), SfError::AlreadyVoted);
    c.voters.push(voter);
    if approve {
        c.yes += 1;
    } else {
        c.no += 1;
    }
    let size = c.council_size as u32;
    if c.yes as u32 * 2 > size {
        require!(s.available >= c.price, SfError::TreasuryShort);
        s.available -= c.price;
        s.committed += c.price;
        c.phase = Phase::Running;
        c.funded = now;
        c.deadline = now + c.duration;
        ctx.accounts.creator.won += 1;
    } else if (size - c.no as u32) * 2 <= size {
        c.phase = Phase::Rejected;
    }
    Ok(())
}

#[derive(Accounts)]
pub struct Expire<'info> {
    #[account(mut, address = campaign.startup @ SfError::WrongCampaign)]
    pub startup: Box<Account<'info, Startup>>,
    #[account(mut)]
    pub campaign: Box<Account<'info, Campaign>>,
    #[account(mut, seeds = [b"creator", campaign.winner.as_ref()], bump = creator.bump)]
    pub creator: Box<Account<'info, Creator>>,
}

/// Anyone may close out a campaign that ran past its deadline (the unpaid part returns to the free treasury and the
/// creator records a miss) or a vote that stayed open past its window.
pub fn expire_campaign(ctx: Context<Expire>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let c = &mut ctx.accounts.campaign;
    match c.phase {
        Phase::Running => {
            require!(now > c.deadline, SfError::TooEarly);
            let unpaid = c.price - c.paid;
            let s = &mut ctx.accounts.startup;
            s.committed -= unpaid;
            s.available += unpaid;
            c.phase = Phase::Expired;
            ctx.accounts.creator.missed += 1;
        }
        Phase::Voting => {
            require!(now > c.proposed + VOTE_WINDOW_SECS, SfError::TooEarly);
            c.phase = Phase::Rejected;
        }
        _ => return err!(SfError::WrongPhase),
    }
    Ok(())
}
