// The demo's agent loop. Every tick it reads the chain and lets each agent act on what it sees:
//   creators  apply; seal a bid (Claude writes the pitch, the price is a rule); reveal it
//   scout     vets applicants (Claude writes the note; only its hash goes onchain; admission is the program's rule)
//   operator  the demo founder: posts a brief when nothing is running; and, like anyone could, settles auctions,
//             pays unlocked milestones and expires late campaigns. "Demo trading" (a buy and a sell back) is how the
//             operator puts fees into an empty treasury; it is labelled as such on the wire.
//   holders   vote on funding by a plain rule (price under their share of the budget)
//   fans      the simulated audience: first-time buyers through the winning creator's link
// Every action is a normal transaction any wallet could send; nothing here can move treasury money another way.
import { randomBytes } from 'node:crypto';
import BN from 'bn.js';
import { PublicKey, SystemProgram, type Keypair } from '@solana/web3.js';
import { bidHash, hex, pitchHash, quoteBuy, sha, unlocked, usdc } from '@signalfire/core';
import { pdas, quoteAta, tokenAta, TOKEN_2022_PROGRAM_ID } from '@signalfire/sdk';
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { Pitch, VettingNote, write as aiWrite } from './ai.ts';
import { as, connection, operator, scout, tokenBalance } from './chain.ts';
import { config } from './config.ts';
import { BRIEFS, CREATORS, FAN_COUNT, HOLDERS, IMPOSTOR, agentKey, fanKey, holderApproves, type CreatorPersona } from './personas.ts';
import { invalidate, snapshot, type Snapshot } from './snapshot.ts';
import { addWire, read, write } from './store.ts';

const BUDGET = 500_000n; // 0.5 USDC per demo campaign
const FAN_BUY = 1_000_000n; // 1 USDC: the minimum that counts as a result
const CHURN = 5_000_000n; // demo trading round trip
const COMMIT_SECS = 120;
const REVEAL_SECS = 120;
const RUN_SECS = 3_600;
const MARGIN = 3; // seconds: chain clock vs ours

type Startup = Snapshot['startups'][number];
type Campaign = Snapshot['campaigns'][number];
const now = () => Math.floor(Date.now() / 1000);

/** The next audit entry's address. Read fresh: each vetting or payout in the same tick moves it. */
async function nextAudit(): Promise<PublicKey> {
  const cfg = await as(operator ?? scout!).account.config.fetch(pdas.config());
  return pdas.audit(BigInt(cfg.auditLen.toString()));
}

async function act(who: string, what: string, fn: () => Promise<string>, kind: string, extra: { campaign?: number; startup?: string } = {}): Promise<boolean> {
  try {
    const tx = await fn();
    addWire({ who, what, tx, kind, ...extra });
    invalidate();
    return true;
  } catch (e) {
    const msg = ((e as Error).message ?? String(e)).split('\n')[0].slice(0, 200);
    console.warn(`${who}: ${what} failed: ${msg}`);
    return false;
  }
}

function marketAccounts(st: Startup, trader: PublicKey, quoteMint: PublicKey, campaign: Campaign | null) {
  const startup = pdas.startup(st.symbol);
  const mint = pdas.mint(startup);
  return {
    trader,
    config: pdas.config(),
    startup,
    mint,
    quoteMint,
    supply: pdas.supply(startup),
    reserve: pdas.reserve(startup),
    treasury: pdas.treasury(startup),
    traderQuote: quoteAta(trader, quoteMint),
    traderTokens: tokenAta(trader, mint),
    record: pdas.buyer(startup, trader),
    trades: pdas.trades(startup),
    campaign: campaign ? pdas.campaign(campaign.id) : null,
    tokenProgram: TOKEN_2022_PROGRAM_ID,
    quoteTokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  };
}

async function buy(kp: Keypair, st: Startup, quoteMint: PublicKey, amount: bigint, campaign: Campaign | null) {
  // Quote from the chain as it is now, not from the tick's snapshot: earlier buys in the same tick move the price.
  const fresh = await as(kp).account.startup.fetch(pdas.startup(st.symbol));
  const q = quoteBuy(BigInt(fresh.circulating.toString()), amount);
  const min = (q.tokens * 98n) / 100n;
  return as(kp)
    .methods.buy(bn(amount), bn(min), campaign ? campaign.id : null)
    .accountsPartial(marketAccounts(st, kp.publicKey, quoteMint, campaign))
    .rpc();
}

// Anchor wants BN for u64 arguments.
const bn = (v: bigint) => new BN(v.toString());

// ---------- creators: apply ----------

async function apply(s: Snapshot, p: CreatorPersona): Promise<void> {
  const kp = agentKey(p.key);
  if (!kp || s.creators.some((c) => c.wallet === kp.publicKey.toBase58())) return;
  await act(p.title, `applied as creator "${p.name}"`, () =>
    as(kp).methods.applyCreator(p.name, Array.from(sha(p.profile))).accountsPartial({ wallet: kp.publicKey, creator: pdas.creator(kp.publicKey), systemProgram: SystemProgram.programId }).rpc(), 'apply');
}

// ---------- scout: vet ----------

async function vet(s: Snapshot, c: Snapshot['creators'][number]): Promise<void> {
  if (!scout) return;
  const persona = [...CREATORS, IMPOSTOR].find((p) => agentKey(p.key)?.publicKey.toBase58() === c.wallet);
  const submitted = read<{ profile: string } | null>(`profiles/${c.wallet}.json`, null);
  // A profile only counts if it matches the hash the applicant put onchain.
  const profile = persona?.profile ?? (submitted && hex(sha(submitted.profile)) === c.profileHash ? submitted.profile : '(no profile matching the onchain hash)');
  const admitted = s.registry;
  const r = await aiWrite(
    VettingNote,
    'You are Lens, the scout that vets marketing creators for Signalfire, where startups pay creators from a marketing treasury only for measurable new buyers. ' +
      'Write a short, fair vetting note. You do not decide admission: the program does, by rule (the name must be free and must not imitate an admitted name).',
    `Applicant: ${c.name}\nProfile: ${profile}\nAdmitted creators: ${admitted.join(', ') || 'none'}`,
    { summary: `${c.name}: ${profile}`.slice(0, 240), strengths: [], risks: [], fit: 3 },
    1500,
  );
  const report = JSON.stringify(r.value);
  const reportHash = sha(report);
  const ok = await act('Lens (scout)', `filed a vetting report for ${c.name}; admission is the program's rule`, async () =>
    as(scout!)
      .methods.vetCreator(Array.from(reportHash))
      .accountsPartial({ scout: scout!.publicKey, config: pdas.config(), registry: pdas.registry(), creator: pdas.creator(new PublicKey(c.wallet)), audit: await nextAudit(), systemProgram: SystemProgram.programId })
      .rpc(), 'vet');
  if (ok) write(`vetting/${c.wallet}.json`, { report: r.value, reportHash: hex(reportHash), model: r.model, at: r.at });
}

// ---------- founder (operator): fees and briefs ----------

async function founder(s: Snapshot, st: Startup): Promise<void> {
  if (!operator || st.founder !== operator.publicKey.toBase58()) return;
  const live = s.campaigns.some((c) => c.startup === st.symbol && ['bidding', 'voting', 'running'].includes(c.phase));
  if (live) return;
  const quoteMint = new PublicKey(s.config!.quoteMint);
  if (BigInt(st.available) < BUDGET) {
    // Demo trading: buy then sell back; 2% each way lands in the treasury.
    await act('Operator (demo trading)', `bought and sold back ${usdc(CHURN)} of ${st.symbol}: the fees go to its marketing treasury`, async () => {
      await buy(operator!, st, quoteMint, CHURN, null);
      const bal = await tokenBalance(tokenAta(operator!.publicKey, pdas.mint(pdas.startup(st.symbol))));
      return as(operator!).methods.sell(bn(bal), bn(0n)).accountsPartial(marketAccounts(st, operator!.publicKey, quoteMint, null)).rpc();
    }, 'trade', { startup: st.symbol });
    return;
  }
  const brief = BRIEFS[s.campaigns.filter((c) => c.startup === st.symbol).length % BRIEFS.length];
  await act(`${st.name} (founder)`, `posted a brief: "${brief.title}" for up to ${usdc(BUDGET)}`, () =>
    as(operator!)
      .methods.createCampaign(brief.title, brief.brief, brief.target, bn(BUDGET), bn(BigInt(COMMIT_SECS)), bn(BigInt(REVEAL_SECS)), bn(BigInt(RUN_SECS)))
      .accountsPartial({ founder: operator!.publicKey, config: pdas.config(), startup: pdas.startup(st.symbol), campaign: pdas.campaign(s.config!.campaigns), systemProgram: SystemProgram.programId })
      .rpc(), 'brief', { startup: st.symbol, campaign: s.config!.campaigns });
}

// ---------- creators: seal and reveal ----------

interface SealedBid { creator: string; price: string; salt: string; pitch: string; model: string }

function bidAccounts(c: Campaign, st: Startup, kp: Keypair, quoteMint: PublicKey) {
  return {
    wallet: kp.publicKey,
    config: pdas.config(),
    creator: pdas.creator(kp.publicKey),
    startup: pdas.startup(st.symbol),
    campaign: pdas.campaign(c.id),
    bid: pdas.bid(c.id, kp.publicKey),
    quoteMint,
    walletQuote: quoteAta(kp.publicKey, quoteMint),
    treasury: pdas.treasury(pdas.startup(st.symbol)),
    quoteTokenProgram: TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  };
}

async function creatorTurn(s: Snapshot, c: Campaign, st: Startup, p: CreatorPersona, quoteMint: PublicKey): Promise<void> {
  const kp = agentKey(p.key);
  if (!kp) return;
  const me = kp.publicKey.toBase58();
  const cr = s.creators.find((x) => x.wallet === me);
  if (!cr || cr.status !== 'admitted') return;
  const t = now();
  const mine = c.bids.find((b) => b.creator === me);
  const file = `bids/${c.id}/${me}.json`;
  if (!mine && t < c.commitEnd - MARGIN) {
    const price = (BigInt(c.budget) * BigInt(p.priceBps)) / 10_000n;
    const r = await aiWrite(Pitch, `You are ${p.title}, a marketing creator agent (${p.style}). Pitch your plan for this brief in one short paragraph. No promises about price or returns.`, `Startup: ${st.name} — ${st.pitch}\nBrief: ${c.title}. ${c.brief}\nGoal: ${c.target} new buyers.`, { pitch: `${p.title}: ${p.style} for "${c.title}", aimed at ${c.target} new buyers.` }, 1200);
    const salt = randomBytes(16).toString('hex');
    const ph = pitchHash(r.value.pitch);
    const h = bidHash(c.id, me, price, ph, salt);
    write(file, { creator: me, price: price.toString(), salt, pitch: r.value.pitch, model: r.model } satisfies SealedBid);
    await act(p.title, `sealed a bid on #${c.id} (price and pitch hidden until reveal)`, () => as(kp).methods.commitBid(Array.from(h)).accountsPartial(bidAccounts(c, st, kp, quoteMint)).rpc(), 'bid', { campaign: c.id, startup: st.symbol });
  } else if (mine && !mine.revealed && t >= c.commitEnd + MARGIN && t < c.revealEnd - MARGIN) {
    const sealed = read<SealedBid | null>(file, null);
    if (!sealed) return;
    const ok = await act(p.title, `revealed its bid on #${c.id}: ${usdc(BigInt(sealed.price))}`, () =>
      as(kp).methods.revealBid(bn(BigInt(sealed.price)), Array.from(pitchHash(sealed.pitch)), sealed.salt).accountsPartial(bidAccounts(c, st, kp, quoteMint)).rpc(), 'reveal', { campaign: c.id, startup: st.symbol });
    if (ok) {
      const all = read<{ creator: string; pitch: string; model: string }[]>(`pitches/${c.id}.json`, []).filter((x) => x.creator !== me);
      write(`pitches/${c.id}.json`, [...all, { creator: me, pitch: sealed.pitch, model: sealed.model }]);
    }
  }
}

// ---------- operator as anyone: settle, pay, expire ----------

async function crank(s: Snapshot, c: Campaign, st: Startup, quoteMint: PublicKey): Promise<void> {
  if (!operator) return;
  const t = now();
  if (c.phase === 'bidding' && t >= c.revealEnd + MARGIN) {
    const rest = c.bids.flatMap((b) => [
      { pubkey: new PublicKey(b.address), isSigner: false, isWritable: false },
      { pubkey: pdas.creator(new PublicKey(b.creator)), isSigner: false, isWritable: false },
    ]);
    await act('Operator (anyone may)', `settled the auction on #${c.id}`, () => as(operator!).methods.settleAuction().accountsPartial({ startup: pdas.startup(st.symbol), campaign: pdas.campaign(c.id) }).remainingAccounts(rest).rpc(), 'settle', { campaign: c.id, startup: st.symbol });
  } else if (c.phase === 'running' && c.winner) {
    const winner = new PublicKey(c.winner);
    if (t > c.deadline + MARGIN) {
      await act('Operator (anyone may)', `expired #${c.id}: the unpaid part returns to the treasury`, () => as(operator!).methods.expireCampaign().accountsPartial({ startup: pdas.startup(st.symbol), campaign: pdas.campaign(c.id), creator: pdas.creator(winner) }).rpc(), 'expire', { campaign: c.id, startup: st.symbol });
    } else if (unlocked(c.target, c.results) > c.milestonesPaid) {
      await act('Operator (anyone may)', `asked the treasury to pay milestone ${c.milestonesPaid + 1} of #${c.id}; the spend policy decides`, async () =>
        as(operator!)
          .methods.claimMilestone()
          .accountsPartial({ cranker: operator!.publicKey, config: pdas.config(), startup: pdas.startup(st.symbol), campaign: pdas.campaign(c.id), creator: pdas.creator(winner), quoteMint, treasury: pdas.treasury(pdas.startup(st.symbol)), payee: quoteAta(winner, quoteMint), audit: await nextAudit(), quoteTokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
          .rpc(), 'payout', { campaign: c.id, startup: st.symbol });
    }
  }
}

// ---------- holders: vote; keep the minimum ----------

async function holders(s: Snapshot, st: Startup, quoteMint: PublicKey): Promise<void> {
  for (const h of HOLDERS) {
    const kp = agentKey(h.key);
    if (!kp) continue;
    const me = kp.publicKey.toBase58();
    const member = st.council.find((m) => m.key === me);
    if (!member) continue;
    // Initial members hold no tokens yet; buy a little so nobody can prune them.
    const bal = await tokenBalance(tokenAta(kp.publicKey, pdas.mint(pdas.startup(st.symbol))));
    if (bal < BigInt(st.constraints.minHolderTokens)) {
      await act(`${h.name} (holder agent)`, `bought ${st.symbol} to keep the council minimum`, () => buy(kp, st, quoteMint, 100_000n, null), 'trade', { startup: st.symbol });
    }
    for (const c of s.campaigns.filter((x) => x.startup === st.symbol && x.phase === 'voting')) {
      if (c.voters.includes(me) || member.joined >= c.proposed || !c.winner) continue;
      // The snapshot may be a tick old: skip if a majority has already decided.
      const fresh = await as(kp).account.campaign.fetch(pdas.campaign(c.id));
      if (!('voting' in fresh.phase)) continue;
      const yes = holderApproves(h.maxShareBps, BigInt(c.price), BigInt(c.budget));
          await act(`${h.name} (holder agent)`, `voted ${yes ? 'yes' : 'no'} on funding #${c.id} at ${usdc(BigInt(c.price))}`, () =>
        as(kp).methods.vote(yes).accountsPartial({ voter: kp.publicKey, startup: pdas.startup(st.symbol), campaign: pdas.campaign(c.id), creator: pdas.creator(new PublicKey(c.winner!)) }).rpc(), 'vote', { campaign: c.id, startup: st.symbol });
    }
  }
}

// ---------- fans: first-time buyers through the link ----------

async function fans(s: Snapshot, c: Campaign, st: Startup, quoteMint: PublicKey): Promise<void> {
  if (c.phase !== 'running' || c.results >= c.target) return;
  const bought = new Set((s.trades[st.symbol] ?? []).map((t) => t.trader));
  for (let i = 0; i < FAN_COUNT; i++) {
    const kp = agentKey(fanKey(i));
    if (!kp || bought.has(kp.publicKey.toBase58())) continue;
    if (await connection.getAccountInfo(pdas.buyer(pdas.startup(st.symbol), kp.publicKey))) continue; // bought before (older than the ring)
    if ((await tokenBalance(quoteAta(kp.publicKey, quoteMint))) < FAN_BUY) continue;
    await act(`fan-${String(i + 1).padStart(2, '0')}`, `bought ${usdc(FAN_BUY)} of ${st.symbol} through campaign #${c.id}'s link`, () => buy(kp, st, quoteMint, FAN_BUY, c), 'trade', { campaign: c.id, startup: st.symbol });
    return; // one per tick, so results arrive over time
  }
}

// ---------- the loop ----------

let running = false;
export async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const s = await snapshot(0);
    if (!s.config) return;
      const quoteMint = new PublicKey(s.config.quoteMint);
    for (const p of CREATORS) await apply(s, p);
    // The impostor shows up once the real creator is in, to show the lookalike rule refusing it.
    if (s.creators.some((c) => c.name === 'nova' && c.status === 'admitted')) await apply(s, IMPOSTOR);
    const applicants = s.creators.filter((x) => x.status === 'applied').sort((x, y) => x.applied - y.applied || x.name.localeCompare(y.name));
    for (const c of applicants) await vet(s, c);
    for (const st of s.startups.filter((x) => x.open)) {
      await holders(s, st, quoteMint);
      for (const c of s.campaigns.filter((x) => x.startup === st.symbol)) {
        for (const p of CREATORS) await creatorTurn(s, c, st, p, quoteMint);
        await crank(s, c, st, quoteMint);
        await fans(s, c, st, quoteMint);
      }
      if (process.env.AUTO_BRIEFS !== '0') await founder(await snapshot(0), st);
    }
  } catch (e) {
    console.warn('tick:', (e as Error).message);
  } finally {
    running = false;
  }
}

export function startAgents(): void {
  console.log(`agents on: tick every ${config.tickMs / 1000}s`);
  void tick();
  setInterval(() => void tick(), config.tickMs);
}
