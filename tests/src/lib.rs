//! End-to-end tests of the Signalfire program on LiteSVM: the whole loop from launch to the last milestone payout.
//!
//! Anchor 0.32 speaks solana 2.x types and LiteSVM 0.18 speaks 3.x, so instructions are built with Anchor (data and
//! account metas) and converted at the boundary: a pubkey is 32 bytes on both sides.
#![cfg(test)]

use anchor_lang::{AccountDeserialize, InstructionData, ToAccountMetas};
use anchor_spl::associated_token::get_associated_token_address_with_program_id as ata_of;
use litesvm::LiteSVM;
use solana_address::Address;
use solana_clock::Clock;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_signer::Signer;
use solana_transaction::Transaction;

use signalfire::rules::{self, BID_BOND};
use signalfire::state::{AuditEntry, Campaign, Creator, CreatorStatus, Phase, Startup};

type P = anchor_lang::prelude::Pubkey;

const USDC: u64 = 1_000_000;

fn a(p: &P) -> Address {
    Address::new_from_array(p.to_bytes())
}
fn p(a: &Address) -> P {
    P::new_from_array(a.to_bytes())
}

fn token_22() -> P {
    anchor_spl::token_2022::ID
}
fn token_classic() -> P {
    anchor_spl::token::ID
}

struct Env {
    svm: LiteSVM,
    admin: Keypair,
    quote: P,
    program: P,
}

impl Env {
    fn new() -> Env {
        let mut svm = LiteSVM::new();
        let admin = Keypair::new();
        svm.airdrop(&admin.pubkey(), 100_000_000_000).unwrap();
        let program = signalfire::ID;
        let so = concat!(env!("CARGO_MANIFEST_DIR"), "/../target/deploy/signalfire.so");
        svm.add_program_from_file(a(&program), so).expect("run `anchor build` first");
        // LiteSVM deploys with no upgrade authority; make the admin the upgrade authority, as on devnet.
        let (pd, _) = Address::find_program_address(&[program.as_ref()], &a(&anchor_lang::solana_program::bpf_loader_upgradeable::ID));
        let mut acct = svm.get_account(&pd).unwrap();
        acct.data[12] = 1;
        acct.data[13..45].copy_from_slice(admin.pubkey().as_ref());
        svm.set_account(pd, acct).unwrap();

        // A stand-in for devnet USDC: a classic SPL mint with 6 decimals.
        let mint = Keypair::new();
        let rent = svm.minimum_balance_for_rent_exemption(82);
        let create = Instruction {
            program_id: Address::new_from_array(anchor_lang::system_program::ID.to_bytes()),
            accounts: vec![AccountMeta::new(admin.pubkey(), true), AccountMeta::new(mint.pubkey(), true)],
            data: {
                // SystemInstruction::CreateAccount { lamports, space, owner }
                let mut d = vec![0u8, 0, 0, 0];
                d.extend_from_slice(&rent.to_le_bytes());
                d.extend_from_slice(&82u64.to_le_bytes());
                d.extend_from_slice(&token_classic().to_bytes());
                d
            },
        };
        let init = spl_token_interface::instruction::initialize_mint2(
            &spl_token_interface::ID,
            &mint.pubkey(),
            &admin.pubkey(),
            None,
            6,
        )
        .unwrap();
        let mut env = Env { svm, admin, quote: p(&mint.pubkey()), program };
        let admin = env.admin.insecure_clone();
        env.send(vec![create, init], &[&admin, &mint]).unwrap();
        env
    }

    fn send(&mut self, ixs: Vec<Instruction>, signers: &[&Keypair]) -> Result<(), String> {
        let payer = signers[0].pubkey();
        let tx = Transaction::new_signed_with_payer(&ixs, Some(&payer), signers, self.svm.latest_blockhash());
        let r = self.svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}\n{}", e.err, e.meta.logs.join("\n")));
        self.svm.expire_blockhash();
        r
    }

    fn call(&mut self, accounts: impl ToAccountMetas, data: impl InstructionData, signers: &[&Keypair]) -> Result<(), String> {
        let ix = Instruction {
            program_id: a(&self.program),
            accounts: accounts
                .to_account_metas(None)
                .into_iter()
                .map(|m| AccountMeta { pubkey: a(&m.pubkey), is_signer: m.is_signer, is_writable: m.is_writable })
                .collect(),
            data: data.data(),
        };
        self.send(vec![ix], signers)
    }

    fn call_with(&mut self, accounts: impl ToAccountMetas, extra: Vec<(P, bool)>, data: impl InstructionData, signers: &[&Keypair]) -> Result<(), String> {
        let mut metas: Vec<AccountMeta> = accounts
            .to_account_metas(None)
            .into_iter()
            .map(|m| AccountMeta { pubkey: a(&m.pubkey), is_signer: m.is_signer, is_writable: m.is_writable })
            .collect();
        for (k, w) in extra {
            metas.push(AccountMeta { pubkey: a(&k), is_signer: false, is_writable: w });
        }
        let ix = Instruction { program_id: a(&self.program), accounts: metas, data: data.data() };
        self.send(vec![ix], signers)
    }

    fn user(&mut self, usdc: u64) -> Keypair {
        let k = Keypair::new();
        self.svm.airdrop(&k.pubkey(), 10_000_000_000).unwrap();
        let ata = ata_of(&p(&k.pubkey()), &self.quote, &token_classic());
        let create = spl_associated_token_account_interface::instruction::create_associated_token_account(
            &self.admin.pubkey(),
            &k.pubkey(),
            &a(&self.quote),
            &spl_token_interface::ID,
        );
        let mut ixs = vec![create];
        if usdc > 0 {
            ixs.push(
                spl_token_interface::instruction::mint_to(&spl_token_interface::ID, &a(&self.quote), &a(&ata), &self.admin.pubkey(), &[], usdc)
                    .unwrap(),
            );
        }
        let admin = self.admin.insecure_clone();
        self.send(ixs, &[&admin]).unwrap();
        k
    }

    fn pda(&self, seeds: &[&[u8]]) -> P {
        P::find_program_address(seeds, &self.program).0
    }

    fn get<T: AccountDeserialize>(&self, key: &P) -> T {
        let acct = self.svm.get_account(&a(key)).expect("account missing");
        T::try_deserialize(&mut acct.data.as_slice()).unwrap()
    }

    fn amount(&self, token_account: &P) -> u64 {
        match self.svm.get_account(&a(token_account)) {
            Some(acct) if acct.data.len() >= 72 => u64::from_le_bytes(acct.data[64..72].try_into().unwrap()),
            _ => 0,
        }
    }

    fn usdc_of(&self, owner: &Keypair) -> u64 {
        self.amount(&ata_of(&p(&owner.pubkey()), &self.quote, &token_classic()))
    }

    fn warp(&mut self, secs: i64) {
        let mut c = self.svm.get_sysvar::<Clock>();
        c.unix_timestamp += secs;
        c.slot += (secs as u64) * 2 + 1;
        self.svm.set_sysvar(&c);
    }

    fn config(&self) -> P {
        self.pda(&[b"config"])
    }
}

struct Glow {
    startup: P,
    mint: P,
    founder: Keypair,
}

impl Env {
    fn setup(&mut self, scout: &Keypair) {
        let admin = self.admin.insecure_clone();
        let (pd, _) = P::find_program_address(&[self.program.as_ref()], &anchor_lang::solana_program::bpf_loader_upgradeable::ID);
        self.call(
            signalfire::accounts::Initialize {
                admin: p(&admin.pubkey()),
                config: self.config(),
                registry: self.pda(&[b"registry"]),
                quote_mint: self.quote,
                program: self.program,
                program_data: pd,
                system_program: anchor_lang::system_program::ID,
            },
            signalfire::instruction::Initialize {},
            &[&admin],
        )
        .unwrap();
        self.call(
            signalfire::accounts::AdminOnly { admin: p(&admin.pubkey()), config: self.config() },
            signalfire::instruction::SetScout { scout: p(&scout.pubkey()), enabled: true },
            &[&admin],
        )
        .unwrap();
    }

    fn launch(&mut self, symbol: &str, council: Vec<P>) -> Glow {
        let founder = self.user(0);
        let startup = self.pda(&[b"startup", symbol.as_bytes()]);
        let mint = self.pda(&[b"mint", startup.as_ref()]);
        self.call(
            signalfire::accounts::LaunchStartup {
                founder: p(&founder.pubkey()),
                config: self.config(),
                startup,
                mint,
                trades: self.pda(&[b"trades", startup.as_ref()]),
                token_program: token_22(),
                system_program: anchor_lang::system_program::ID,
            },
            signalfire::instruction::LaunchStartup {
                symbol: symbol.into(),
                name: "Glowpath".into(),
                pitch: "Study spots, rated by students".into(),
                uri: "https://example.test/api/meta/GLOW".into(),
                github: "glowpath".into(),
                repo: "glowpath/app".into(),
                council,
                constraints: None,
            },
            &[&founder],
        )
        .unwrap();
        self.call(
            signalfire::accounts::OpenMarket {
                founder: p(&founder.pubkey()),
                config: self.config(),
                startup,
                mint,
                quote_mint: self.quote,
                supply: self.pda(&[b"supply", startup.as_ref()]),
                reserve: self.pda(&[b"reserve", startup.as_ref()]),
                treasury: self.pda(&[b"treasury", startup.as_ref()]),
                token_program: token_22(),
                quote_token_program: token_classic(),
                system_program: anchor_lang::system_program::ID,
            },
            signalfire::instruction::OpenMarket {},
            &[&founder],
        )
        .unwrap();
        Glow { startup, mint, founder }
    }

    fn market_accounts(&self, g: &Glow, trader: &Keypair, campaign: Option<P>) -> signalfire::accounts::Market {
        let t = p(&trader.pubkey());
        signalfire::accounts::Market {
            trader: t,
            config: self.config(),
            startup: g.startup,
            mint: g.mint,
            quote_mint: self.quote,
            supply: self.pda(&[b"supply", g.startup.as_ref()]),
            reserve: self.pda(&[b"reserve", g.startup.as_ref()]),
            treasury: self.pda(&[b"treasury", g.startup.as_ref()]),
            trader_quote: ata_of(&t, &self.quote, &token_classic()),
            trader_tokens: ata_of(&t, &g.mint, &token_22()),
            record: self.pda(&[b"buyer", g.startup.as_ref(), t.as_ref()]),
            trades: self.pda(&[b"trades", g.startup.as_ref()]),
            campaign,
            token_program: token_22(),
            quote_token_program: token_classic(),
            associated_token_program: anchor_spl::associated_token::ID,
            system_program: anchor_lang::system_program::ID,
        }
    }

    fn buy(&mut self, g: &Glow, who: &Keypair, usdc: u64, campaign: Option<u32>) -> Result<(), String> {
        let c = campaign.map(|id| self.pda(&[b"campaign", &id.to_le_bytes()]));
        let acc = self.market_accounts(g, who, c);
        self.call(acc, signalfire::instruction::Buy { usdc_in: usdc, min_tokens_out: 1, ref_campaign: campaign }, &[who])
    }

    fn creator(&mut self, scout: &Keypair, name: &str) -> (Keypair, Result<(), String>) {
        let k = self.user(10 * USDC);
        let creator = self.pda(&[b"creator", k.pubkey().as_ref()]);
        self.call(
            signalfire::accounts::ApplyCreator { wallet: p(&k.pubkey()), creator, system_program: anchor_lang::system_program::ID },
            signalfire::instruction::ApplyCreator { name: name.into(), profile_hash: rules::sha(name) },
            &[&k],
        )
        .unwrap();
        let r = self.vet(scout, &k);
        (k, r)
    }

    fn vet(&mut self, scout: &Keypair, k: &Keypair) -> Result<(), String> {
        let config: signalfire::state::Config = self.get(&self.config());
        let audit = self.pda(&[b"audit", &config.audit_len.to_le_bytes()]);
        self.call(
            signalfire::accounts::VetCreator {
                scout: p(&scout.pubkey()),
                config: self.config(),
                registry: self.pda(&[b"registry"]),
                creator: self.pda(&[b"creator", k.pubkey().as_ref()]),
                audit,
                system_program: anchor_lang::system_program::ID,
            },
            signalfire::instruction::VetCreator { report_hash: rules::sha("report") },
            &[scout],
        )
    }

    fn bid_accounts(&self, g: &Glow, id: u32, k: &Keypair) -> signalfire::accounts::BidAccounts {
        let w = p(&k.pubkey());
        signalfire::accounts::BidAccounts {
            wallet: w,
            config: self.config(),
            creator: self.pda(&[b"creator", w.as_ref()]),
            startup: g.startup,
            campaign: self.pda(&[b"campaign", &id.to_le_bytes()]),
            bid: self.pda(&[b"bid", &id.to_le_bytes(), w.as_ref()]),
            quote_mint: self.quote,
            wallet_quote: ata_of(&w, &self.quote, &token_classic()),
            treasury: self.pda(&[b"treasury", g.startup.as_ref()]),
            quote_token_program: token_classic(),
            system_program: anchor_lang::system_program::ID,
        }
    }

    fn claim(&mut self, g: &Glow, id: u32, winner: &P) -> Result<(), String> {
        let cranker = self.user(0);
        let config: signalfire::state::Config = self.get(&self.config());
        let campaign = self.pda(&[b"campaign", &id.to_le_bytes()]);
        self.call(
            signalfire::accounts::ClaimMilestone {
                cranker: p(&cranker.pubkey()),
                config: self.config(),
                startup: g.startup,
                campaign,
                creator: self.pda(&[b"creator", winner.as_ref()]),
                quote_mint: self.quote,
                treasury: self.pda(&[b"treasury", g.startup.as_ref()]),
                payee: ata_of(winner, &self.quote, &token_classic()),
                audit: self.pda(&[b"audit", &config.audit_len.to_le_bytes()]),
                quote_token_program: token_classic(),
                system_program: anchor_lang::system_program::ID,
            },
            signalfire::instruction::ClaimMilestone {},
            &[&cranker],
        )
    }

    fn last_audit(&self) -> AuditEntry {
        let config: signalfire::state::Config = self.get(&self.config());
        self.get(&self.pda(&[b"audit", &(config.audit_len - 1).to_le_bytes()]))
    }
}

#[test]
fn launch_trade_and_the_fee_only_reaches_the_treasury() {
    let mut env = Env::new();
    let scout = env.user(0);
    env.setup(&scout);
    let council = env.user(0);
    let g = env.launch("GLOW", vec![p(&council.pubkey())]);

    // Whole supply on the curve, mint authority gone, founder holds nothing.
    let supply = env.pda(&[b"supply", g.startup.as_ref()]);
    assert_eq!(env.amount(&supply), 1_000_000_000_000);
    let mint = env.svm.get_account(&a(&g.mint)).unwrap();
    assert_eq!(&mint.data[0..4], &[0, 0, 0, 0], "mint authority must be None");
    assert!(String::from_utf8_lossy(&mint.data).contains("Glowpath (not equity)"));

    let alice = env.user(100 * USDC);
    env.buy(&g, &alice, 10 * USDC, None).unwrap();
    let s: Startup = env.get(&g.startup);
    assert_eq!(s.circulating, 35_387_222_871); // shared vector
    assert_eq!(s.fees_in, 200_000);
    assert_eq!(s.available, 200_000);
    assert_eq!(s.reserve, 9_800_000);
    assert_eq!(s.buyers, 1);
    let treasury = env.pda(&[b"treasury", g.startup.as_ref()]);
    let reserve = env.pda(&[b"reserve", g.startup.as_ref()]);
    assert_eq!(env.amount(&treasury), 200_000);
    assert_eq!(env.amount(&reserve), 9_800_000);
    assert_eq!(env.usdc_of(&alice), 90 * USDC);

    // Sell half back: 2% of the proceeds to the treasury too.
    let half = s.circulating / 2;
    let acc = env.market_accounts(&g, &alice, None);
    env.call(acc, signalfire::instruction::Sell { tokens: half, min_usdc_out: 1 }, &[&alice]).unwrap();
    let s2: Startup = env.get(&g.startup);
    let q = signalfire::curve::quote_sell(s.circulating as u128, half as u128);
    assert_eq!(s2.fees_in, 200_000 + q.fee as u64);
    assert_eq!(env.amount(&treasury), s2.fees_in);
    assert_eq!(env.amount(&reserve), s2.reserve);
    assert!(s2.reserve as u128 >= signalfire::curve::sell_proceeds(0, s2.circulating as u128));

    // Slippage limit is enforced.
    let acc = env.market_accounts(&g, &alice, None);
    let r = env.call(acc, signalfire::instruction::Buy { usdc_in: USDC, min_tokens_out: u64::MAX, ref_campaign: None }, &[&alice]);
    assert!(r.unwrap_err().contains("Slippage"));
}

#[test]
fn full_campaign_loop() {
    let mut env = Env::new();
    let scout = env.user(0);
    env.setup(&scout);
    let h1 = env.user(0);
    let g = env.launch("GLOW", vec![p(&h1.pubkey())]);

    // Trading fills the treasury: 50 buys of 20 USDC = 20 USDC of fees.
    for _ in 0..50 {
        let t = env.user(20 * USDC);
        env.buy(&g, &t, 20 * USDC, None).unwrap();
    }
    let s: Startup = env.get(&g.startup);
    assert_eq!(s.available, 20 * USDC);

    // A second holder joins the council by balance (min 100 tokens).
    let h2 = env.user(5 * USDC);
    env.buy(&g, &h2, 5 * USDC, None).unwrap();
    env.call(
        signalfire::accounts::JoinHolders {
            holder: p(&h2.pubkey()),
            startup: g.startup,
            holder_tokens: ata_of(&p(&h2.pubkey()), &g.mint, &token_22()),
            token_program: token_22(),
        },
        signalfire::instruction::JoinHolders {},
        &[&h2],
    )
    .unwrap();

    // Creators: two admitted, an impostor refused as a lookalike, logged in the audit trail.
    let (nova, r) = env.creator(&scout, "nova");
    r.unwrap();
    let (quill, r) = env.creator(&scout, "quill");
    r.unwrap();
    let (impostor, r) = env.creator(&scout, "n0va");
    r.unwrap();
    let c: Creator = env.get(&env.pda(&[b"creator", impostor.pubkey().as_ref()]));
    assert_eq!(c.status, CreatorStatus::Refused);
    let e = env.last_audit();
    assert_eq!((e.outcome, e.flags), (rules::OUTCOME_REFUSED, rules::FLAG_LOOKALIKE));
    // Only scouts vet.
    let (eve, _) = (env.user(0), ());
    let (k, _) = env.creator(&eve, "zed-studio");
    assert!(env.vet(&eve, &k).unwrap_err().contains("NotScout"));

    // The founder posts a brief: 3 new buyers for at most 15 USDC.
    let id = 0u32;
    let campaign = env.pda(&[b"campaign", &id.to_le_bytes()]);
    env.call(
        signalfire::accounts::CreateCampaign {
            founder: p(&g.founder.pubkey()),
            config: env.config(),
            startup: g.startup,
            campaign,
            system_program: anchor_lang::system_program::ID,
        },
        signalfire::instruction::CreateCampaign {
            title: "Bring 3 new students".into(),
            brief: "Short videos from study spots".into(),
            target: 3,
            budget: 15 * USDC,
            commit_secs: 600,
            reveal_secs: 600,
            duration_secs: 86_400,
        },
        &[&g.founder],
    )
    .unwrap();

    // Sealed bids. Quill bids 9 USDC, Nova 12 USDC; the impostor can't bid.
    let pitch = rules::pitch_hash("Three reels");
    let bids = [(&quill, 9 * USDC, "salt-q"), (&nova, 12 * USDC, "salt-n")];
    for (k, price, salt) in bids {
        let h = rules::bid_hash(id, &k.pubkey().to_string(), price, &pitch, salt);
        let acc = env.bid_accounts(&g, id, k);
        env.call(acc, signalfire::instruction::CommitBid { hash: h }, &[k]).unwrap();
        assert_eq!(env.usdc_of(k), 10 * USDC - BID_BOND);
    }
    let acc = env.bid_accounts(&g, id, &impostor);
    let r = env.call(acc, signalfire::instruction::CommitBid { hash: [1; 32] }, &[&impostor]);
    assert!(r.unwrap_err().contains("NotAdmitted"));
    let s: Startup = env.get(&g.startup);
    assert_eq!(s.bonds_held, 2 * BID_BOND);

    // Reveal: a wrong opening is refused; Quill reveals, Nova never does (its bond is forfeited).
    env.warp(601);
    let acc = env.bid_accounts(&g, id, &quill);
    let r = env.call(acc, signalfire::instruction::RevealBid { price: 8 * USDC, pitch_hash: pitch, salt: "salt-q".into() }, &[&quill]);
    assert!(r.unwrap_err().contains("BadOpening"));
    let acc = env.bid_accounts(&g, id, &quill);
    env.call(acc, signalfire::instruction::RevealBid { price: 9 * USDC, pitch_hash: pitch, salt: "salt-q".into() }, &[&quill]).unwrap();
    assert_eq!(env.usdc_of(&quill), 10 * USDC);

    // Settle with every bid and its creator.
    env.warp(600);
    let mut extra = vec![];
    for k in [&quill, &nova] {
        extra.push((env.pda(&[b"bid", &id.to_le_bytes(), k.pubkey().as_ref()]), false));
        extra.push((env.pda(&[b"creator", k.pubkey().as_ref()]), false));
    }
    let settle = || signalfire::accounts::Settle { startup: g.startup, campaign };
    // Leaving a bid out is refused.
    let r = env.call_with(settle(), extra[..2].to_vec(), signalfire::instruction::SettleAuction {}, &[&h1]);
    assert!(r.unwrap_err().contains("BadBidList"));
    env.call_with(settle(), extra, signalfire::instruction::SettleAuction {}, &[&h1]).unwrap();
    let c: Campaign = env.get(&campaign);
    assert_eq!(c.phase, Phase::Voting);
    assert_eq!(c.winner, p(&quill.pubkey()));
    assert_eq!(c.price, 9 * USDC);
    let s: Startup = env.get(&g.startup);
    assert_eq!(s.bonds_held, 0);
    assert_eq!(s.forfeited, BID_BOND);
    // 20 USDC from the first 50 buys, 0.1 from the second holder's 5 USDC buy, plus Nova's forfeited bond.
    assert_eq!(s.available, 20 * USDC + 100_000 + BID_BOND);

    // Holders vote. A holder who joins after the proposal can't vote. Two of two vote yes.
    let late = env.user(5 * USDC);
    env.buy(&g, &late, 5 * USDC, None).unwrap();
    env.call(
        signalfire::accounts::JoinHolders {
            holder: p(&late.pubkey()),
            startup: g.startup,
            holder_tokens: ata_of(&p(&late.pubkey()), &g.mint, &token_22()),
            token_program: token_22(),
        },
        signalfire::instruction::JoinHolders {},
        &[&late],
    )
    .unwrap();
    let vote_acc = |env: &Env, k: &Keypair| signalfire::accounts::Vote {
        voter: p(&k.pubkey()),
        startup: g.startup,
        campaign,
        creator: env.pda(&[b"creator", quill.pubkey().as_ref()]),
    };
    let r = env.call(vote_acc(&env, &late), signalfire::instruction::Vote { approve: true }, &[&late]);
    assert!(r.unwrap_err().contains("NotVoter"));
    env.call(vote_acc(&env, &h1), signalfire::instruction::Vote { approve: true }, &[&h1]).unwrap();
    let r = env.call(vote_acc(&env, &h1), signalfire::instruction::Vote { approve: true }, &[&h1]);
    assert!(r.unwrap_err().contains("AlreadyVoted"));
    assert_eq!(env.get::<Campaign>(&campaign).phase, Phase::Voting);
    let before: Startup = env.get(&g.startup);
    env.call(vote_acc(&env, &h2), signalfire::instruction::Vote { approve: true }, &[&h2]).unwrap();
    let c: Campaign = env.get(&campaign);
    assert_eq!(c.phase, Phase::Running);
    let s: Startup = env.get(&g.startup);
    assert_eq!((s.available, s.committed), (before.available - 9 * USDC, 9 * USDC));

    // Nothing is unlocked yet.
    let winner = p(&quill.pubkey());
    assert!(env.claim(&g, id, &winner).unwrap_err().contains("NothingUnlocked"));

    // Results: first-time buyers of at least 1 USDC through the link. Repeat buyers, small buys and the creator
    // itself don't count.
    let fan1 = env.user(10 * USDC);
    env.buy(&g, &fan1, 2 * USDC, Some(id)).unwrap();
    env.buy(&g, &fan1, 2 * USDC, Some(id)).unwrap(); // repeat buyer
    let small = env.user(10 * USDC);
    env.buy(&g, &small, USDC / 2, Some(id)).unwrap(); // below 1 USDC
    env.buy(&g, &quill, 2 * USDC, Some(id)).unwrap(); // the creator itself
    assert_eq!(env.get::<Campaign>(&campaign).results, 1);

    // Milestone 1 unlocks at 1 of 3.
    env.claim(&g, id, &winner).unwrap();
    let e = env.last_audit();
    assert_eq!((e.outcome, e.flags, e.amount, e.milestone), (rules::OUTCOME_PAID, rules::FLAG_NEW_PAYEE, 3 * USDC, 1));
    assert_eq!(env.usdc_of(&quill), 10 * USDC - 2 * USDC + 3 * USDC);

    for _ in 0..2 {
        let f = env.user(10 * USDC);
        env.buy(&g, &f, 2 * USDC, Some(id)).unwrap();
    }
    // Second payout within 60 s of the first: paid, flagged as a burst.
    env.claim(&g, id, &winner).unwrap();
    let e = env.last_audit();
    assert_eq!((e.outcome, e.flags, e.milestone), (rules::OUTCOME_PAID, rules::FLAG_BURST, 2));
    env.warp(120);
    env.claim(&g, id, &winner).unwrap();
    let c: Campaign = env.get(&campaign);
    assert_eq!((c.phase, c.paid, c.milestones_paid), (Phase::Completed, 9 * USDC, 3));
    let cr: Creator = env.get(&env.pda(&[b"creator", quill.pubkey().as_ref()]));
    assert_eq!((cr.completed, cr.won, cr.payouts, cr.paid_total, cr.results), (1, 1, 3, 9 * USDC, 3));
    let s: Startup = env.get(&g.startup);
    assert_eq!((s.committed, s.paid), (0, 9 * USDC));
    let treasury = env.pda(&[b"treasury", g.startup.as_ref()]);
    assert_eq!(env.amount(&treasury), s.available, "the vault holds exactly the free treasury");
    // Done: nothing more to claim.
    assert!(env.claim(&g, id, &winner).unwrap_err().contains("WrongPhase"));
}

#[test]
fn spend_policy_holds_payouts_over_the_founders_cap() {
    let mut env = Env::new();
    let scout = env.user(0);
    env.setup(&scout);
    let h1 = env.user(0);
    let g = env.launch("CAP", vec![p(&h1.pubkey())]);
    for _ in 0..30 {
        let t = env.user(50 * USDC);
        env.buy(&g, &t, 50 * USDC, None).unwrap();
    }
    // The founder lowers the per-payout cap to 2 USDC: a 3 USDC milestone is held, not paid.
    let mut cons = signalfire::Constraints::default();
    cons.max_payout = 2 * USDC;
    env.call(
        signalfire::accounts::SetConstraints { founder: p(&g.founder.pubkey()), startup: g.startup },
        signalfire::instruction::SetConstraints { constraints: cons },
        &[&g.founder],
    )
    .unwrap();
    let (nova, r) = env.creator(&scout, "nova");
    r.unwrap();
    let id = 0u32;
    let campaign = env.pda(&[b"campaign", &id.to_le_bytes()]);
    env.call(
        signalfire::accounts::CreateCampaign {
            founder: p(&g.founder.pubkey()),
            config: env.config(),
            startup: g.startup,
            campaign,
            system_program: anchor_lang::system_program::ID,
        },
        signalfire::instruction::CreateCampaign {
            title: "One buyer".into(),
            brief: "".into(),
            target: 1,
            budget: 9 * USDC,
            commit_secs: 60,
            reveal_secs: 60,
            duration_secs: 3_600,
        },
        &[&g.founder],
    )
    .unwrap();
    let pitch = rules::pitch_hash("x");
    let h = rules::bid_hash(id, &nova.pubkey().to_string(), 9 * USDC, &pitch, "s");
    let acc = env.bid_accounts(&g, id, &nova);
    env.call(acc, signalfire::instruction::CommitBid { hash: h }, &[&nova]).unwrap();
    env.warp(61);
    let acc = env.bid_accounts(&g, id, &nova);
    env.call(acc, signalfire::instruction::RevealBid { price: 9 * USDC, pitch_hash: pitch, salt: "s".into() }, &[&nova]).unwrap();
    env.warp(61);
    let extra = vec![
        (env.pda(&[b"bid", &id.to_le_bytes(), nova.pubkey().as_ref()]), false),
        (env.pda(&[b"creator", nova.pubkey().as_ref()]), false),
    ];
    env.call_with(signalfire::accounts::Settle { startup: g.startup, campaign }, extra, signalfire::instruction::SettleAuction {}, &[&h1])
        .unwrap();
    env.call(
        signalfire::accounts::Vote { voter: p(&h1.pubkey()), startup: g.startup, campaign, creator: env.pda(&[b"creator", nova.pubkey().as_ref()]) },
        signalfire::instruction::Vote { approve: true },
        &[&h1],
    )
    .unwrap();
    let fan = env.user(5 * USDC);
    env.buy(&g, &fan, 2 * USDC, Some(id)).unwrap();
    let before = env.usdc_of(&nova);
    env.claim(&g, id, &p(&nova.pubkey())).unwrap();
    let e = env.last_audit();
    assert_eq!(e.outcome, rules::OUTCOME_HELD_OVER_CAP);
    assert_eq!(e.flags & rules::FLAG_OVER_CAP, rules::FLAG_OVER_CAP);
    assert_eq!(env.usdc_of(&nova), before, "a held payout moves nothing");

    // After the deadline anyone expires it: the promised 9 USDC returns to the free treasury, the creator logs a miss.
    env.warp(3_601);
    let s0: Startup = env.get(&g.startup);
    env.call(
        signalfire::accounts::Expire { startup: g.startup, campaign, creator: env.pda(&[b"creator", nova.pubkey().as_ref()]) },
        signalfire::instruction::ExpireCampaign {},
        &[&h1],
    )
    .unwrap();
    let s1: Startup = env.get(&g.startup);
    assert_eq!((s1.committed, s1.available), (0, s0.available + 9 * USDC));
    assert_eq!(env.get::<Campaign>(&campaign).phase, Phase::Expired);
    assert_eq!(env.get::<Creator>(&env.pda(&[b"creator", nova.pubkey().as_ref()])).missed, 1);
}

#[test]
fn revoking_an_impostor_frees_the_name_for_the_real_creator() {
    let mut env = Env::new();
    let scout = env.user(0);
    env.setup(&scout);
    // The impostor is vetted first and admitted (no admitted name to imitate yet).
    let (impostor, r) = env.creator(&scout, "n0va");
    r.unwrap();
    // The real creator is now refused as a lookalike of the impostor.
    let (_nova, r) = env.creator(&scout, "nova");
    r.unwrap();
    let c: Creator = env.get(&env.pda(&[b"creator", _nova.pubkey().as_ref()]));
    assert_eq!(c.status, CreatorStatus::Refused);

    // Only the admin can revoke.
    let revoke = |env: &mut Env, signer: &Keypair| {
        env.call(
            signalfire::accounts::RevokeCreator {
                admin: p(&signer.pubkey()),
                config: env.config(),
                registry: env.pda(&[b"registry"]),
                creator: env.pda(&[b"creator", impostor.pubkey().as_ref()]),
            },
            signalfire::instruction::RevokeCreator {},
            &[signer],
        )
    };
    assert!(revoke(&mut env, &scout).is_err());
    let admin = env.admin.insecure_clone();
    revoke(&mut env, &admin).unwrap();
    let reg: signalfire::state::Registry = env.get(&env.pda(&[b"registry"]));
    assert!(reg.names.is_empty());

    // The real creator applies again from a new wallet and is admitted.
    let (nova2, r) = env.creator(&scout, "nova");
    r.unwrap();
    let c: Creator = env.get(&env.pda(&[b"creator", nova2.pubkey().as_ref()]));
    assert_eq!(c.status, CreatorStatus::Admitted);
    // A new impostor wallet is refused again.
    let (n0va2, r) = env.creator(&scout, "n0va");
    r.unwrap();
    let c: Creator = env.get(&env.pda(&[b"creator", n0va2.pubkey().as_ref()]));
    assert_eq!(c.status, CreatorStatus::Refused);
}
