// Unsigned transactions for the web app. The browser posts what the user wants to do; this builds the transaction
// with the user's wallet as fee payer and only signer, simulates it, and returns it with a plain summary and the
// simulation result. The wallet signs it; /api/send submits the signed bytes. The server never holds a user's key,
// and a transaction that fails simulation is never offered for signing.
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { PublicKey, SystemProgram, TransactionMessage, VersionedTransaction, type TransactionInstruction } from '@solana/web3.js';
import BN from 'bn.js';
import { quoteBuy, quoteSell, sha, units, usdc, validName, validSymbol } from '@signalfire/core';
import { pdas, quoteAta, tokenAta, TOKEN_2022_PROGRAM_ID } from '@signalfire/sdk';
import { config } from './config.ts';
import { connection, read } from './chain.ts';
import { snapshot } from './snapshot.ts';
import { write } from './store.ts';

const bn = (v: bigint | number) => new BN(v.toString());
const big = (v: unknown, what: string): bigint => {
  if (typeof v !== 'string' || !/^\d{1,20}$/.test(v)) throw new Error(`${what} must be a whole number of base units`);
  return BigInt(v);
};
const str = (v: unknown, what: string, max: number): string => {
  if (typeof v !== 'string') throw new Error(`${what} is required`);
  const t = v.trim();
  if (t.length > max) throw new Error(`${what} is too long (max ${max})`);
  return t;
};

export interface Built { tx: string; summary: string[]; logs: string[]; units: number | null }

async function finish(payer: PublicKey, ixs: TransactionInstruction[], summary: string[]): Promise<Built> {
  const { blockhash } = await connection.getLatestBlockhash('confirmed');
  const msg = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
  const tx = new VersionedTransaction(msg);
  const sim = await connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: false, commitment: 'confirmed' });
  const logs = sim.value.logs ?? [];
  if (sim.value.err) throw Object.assign(new Error(explain(logs) ?? `simulation failed: ${JSON.stringify(sim.value.err)}`), { logs });
  return { tx: Buffer.from(tx.serialize()).toString('base64'), summary, logs: logs.slice(-12), units: sim.value.unitsConsumed ?? null };
}

/** The program's own error message, from Anchor's log line. */
export function explain(logs: string[]): string | null {
  for (const l of logs) {
    const m = /Error Message: (.+?)\.?$/.exec(l);
    if (m) return m[1];
  }
  const insufficient = logs.find((l) => /insufficient (funds|lamports)/i.test(l));
  if (insufficient) return 'Not enough balance for this (USDC, or SOL for fees and rent).';
  return null;
}

function market(symbol: string, trader: PublicKey, quoteMint: PublicKey, campaign: number | null) {
  const startup = pdas.startup(symbol);
  const mint = pdas.mint(startup);
  return {
    trader, config: pdas.config(), startup, mint, quoteMint,
    supply: pdas.supply(startup), reserve: pdas.reserve(startup), treasury: pdas.treasury(startup),
    traderQuote: quoteAta(trader, quoteMint), traderTokens: tokenAta(trader, mint),
    record: pdas.buyer(startup, trader), trades: pdas.trades(startup),
    campaign: campaign === null ? null : pdas.campaign(campaign),
    tokenProgram: TOKEN_2022_PROGRAM_ID, quoteTokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
  };
}

export async function build(body: Record<string, unknown>): Promise<Built> {
  const wallet = new PublicKey(str(body.wallet, 'wallet', 44));
  const s = await snapshot();
  if (!s.config) throw new Error('the program is not initialised');
  const quoteMint = new PublicKey(s.config.quoteMint);
  const st = typeof body.symbol === 'string' ? s.startups.find((x) => x.symbol === body.symbol) : undefined;
  const needStartup = () => {
    if (!st) throw new Error('no such startup');
    return st;
  };

  switch (body.kind) {
    case 'buy': {
      const x = needStartup();
      const amount = big(body.usdc, 'usdc');
      const campaign = body.campaign === null || body.campaign === undefined ? null : Number(body.campaign);
      if (campaign !== null && !s.campaigns.some((c) => c.id === campaign && c.startup === x.symbol)) throw new Error('that campaign is not this startup’s');
      // Quote from fresh chain state; the slippage limit is the user's.
      const fresh = await read.account.startup.fetch(pdas.startup(x.symbol));
      const q = quoteBuy(BigInt(fresh.circulating.toString()), amount);
      const slip = BigInt(Math.min(Math.max(Number(body.slippageBps ?? 100), 10), 1000));
      const min = (q.tokens * (10_000n - slip)) / 10_000n;
      const ix = await read.methods.buy(bn(amount), bn(min), campaign).accountsPartial(market(x.symbol, wallet, quoteMint, campaign)).instruction();
      return finish(wallet, [ix], [
        `Pay ${usdc(amount)} (devnet USDC) to the ${x.symbol} curve`,
        `Receive about ${units(q.tokens)} ${x.symbol}, at least ${units(min)}`,
        `${usdc(q.fee, 4)} of it is the fee to ${x.symbol}'s marketing treasury`,
        ...(campaign !== null ? [`Tagged with campaign #${campaign}: a first buy of 1 USDC or more counts toward that creator's results`] : []),
      ]);
    }
    case 'sell': {
      const x = needStartup();
      const tokens = big(body.tokens, 'tokens');
      const fresh = await read.account.startup.fetch(pdas.startup(x.symbol));
      const q = quoteSell(BigInt(fresh.circulating.toString()), tokens);
      const slip = BigInt(Math.min(Math.max(Number(body.slippageBps ?? 100), 10), 1000));
      const min = (q.out * (10_000n - slip)) / 10_000n;
      const ix = await read.methods.sell(bn(tokens), bn(min)).accountsPartial(market(x.symbol, wallet, quoteMint, null)).instruction();
      return finish(wallet, [ix], [
        `Sell ${units(tokens)} ${x.symbol} back to the curve`,
        `Receive about ${usdc(q.out, 4)}, at least ${usdc(min, 4)}`,
        `${usdc(q.fee, 4)} goes to ${x.symbol}'s marketing treasury`,
      ]);
    }
    case 'join': {
      const x = needStartup();
      const ix = await read.methods.joinHolders().accountsPartial({ holder: wallet, startup: pdas.startup(x.symbol), holderTokens: tokenAta(wallet, new PublicKey(x.mint)), tokenProgram: TOKEN_2022_PROGRAM_ID }).instruction();
      return finish(wallet, [ix], [`Join ${x.symbol}'s holders' council (one holder, one vote)`, `Needs at least ${units(BigInt(x.constraints.minHolderTokens))} ${x.symbol}; you can be removed if you drop below it`]);
    }
    case 'vote': {
      const id = Number(body.campaign);
      const c = s.campaigns.find((x) => x.id === id);
      if (!c || !c.winner) throw new Error('no campaign waiting for a vote');
      const approve = body.approve === true;
      const ix = await read.methods.vote(approve).accountsPartial({ voter: wallet, startup: pdas.startup(c.startup), campaign: pdas.campaign(id), creator: pdas.creator(new PublicKey(c.winner)) }).instruction();
      return finish(wallet, [ix], [`Vote ${approve ? 'YES' : 'NO'} on funding campaign #${id} (${c.title}) at ${usdc(BigInt(c.price))}`]);
    }
    case 'apply': {
      const name = str(body.name, 'name', 24);
      if (!validName(name)) throw new Error('name: 3–24 characters, a–z, 0–9 and -');
      const profile = str(body.profile, 'profile', 400);
      const ix = await read.methods.applyCreator(name, Array.from(sha(profile))).accountsPartial({ wallet, creator: pdas.creator(wallet), systemProgram: SystemProgram.programId }).instruction();
      // The profile itself stays offchain; its hash goes onchain. The scout reads it from here.
      write(`profiles/${wallet.toBase58()}.json`, { name, profile, at: Date.now() });
      return finish(wallet, [ix], [`Apply as creator "${name}"`, 'Your profile is stored by this server; only its hash goes onchain', 'The scout files a report; the program admits by rule (name free, not a lookalike)']);
    }
    case 'launch': {
      const symbol = str(body.symbol, 'symbol', 8).toUpperCase();
      if (!validSymbol(symbol)) throw new Error('symbol: 2–8 characters, A–Z and 0–9');
      if (s.startups.some((x) => x.symbol === symbol)) throw new Error('that symbol is taken');
      const name = str(body.name, 'name', 32);
      const pitch = str(body.pitch, 'pitch', 200);
      const github = str(body.github ?? '', 'GitHub login', 39);
      const repo = str(body.repo ?? '', 'repository', 100);
      if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('repository: owner/name');
      const startup = pdas.startup(symbol);
      const mint = pdas.mint(startup);
      const ix = await read.methods
        .launchStartup(symbol, name, pitch, `${config.publicUrl}/api/meta/${symbol}`, github, repo, [wallet], null)
        .accountsPartial({ founder: wallet, config: pdas.config(), startup, mint, trades: pdas.trades(startup), tokenProgram: TOKEN_2022_PROGRAM_ID, systemProgram: SystemProgram.programId })
        .instruction();
      return finish(wallet, [ix], [
        `Create ${symbol}: a Token-2022 mint named "${name} (not equity)" with 1,000,000 supply`,
        'You become the founder: you post briefs and set constraints. You receive no tokens and cannot withdraw the treasury.',
        'Next step: open the market (moves the whole supply onto the curve and disables minting)',
      ]);
    }
    case 'open': {
      const x = needStartup();
      if (x.founder !== wallet.toBase58()) throw new Error('only the founder opens the market');
      const startup = pdas.startup(x.symbol);
      const ix = await read.methods
        .openMarket()
        .accountsPartial({ founder: wallet, config: pdas.config(), startup, mint: pdas.mint(startup), quoteMint, supply: pdas.supply(startup), reserve: pdas.reserve(startup), treasury: pdas.treasury(startup), tokenProgram: TOKEN_2022_PROGRAM_ID, quoteTokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
        .instruction();
      return finish(wallet, [ix], [`Open ${x.symbol}'s market: mint the whole supply onto the curve, then switch minting off for good`]);
    }
    case 'brief': {
      const x = needStartup();
      if (x.founder !== wallet.toBase58()) throw new Error('only the founder posts briefs');
      const title = str(body.title, 'title', 64);
      const brief = str(body.brief, 'brief', 280);
      const target = Number(body.target);
      if (!Number.isInteger(target) || target < 1 || target > 1000) throw new Error('target: 1–1000 new buyers');
      const budget = big(body.budget, 'budget');
      const ix = await read.methods
        .createCampaign(title, brief, target, bn(budget), bn(600), bn(600), bn(7 * 86_400))
        .accountsPartial({ founder: wallet, config: pdas.config(), startup: pdas.startup(x.symbol), campaign: pdas.campaign(s.config.campaigns), systemProgram: SystemProgram.programId })
        .instruction();
      return finish(wallet, [ix], [`Post campaign #${s.config.campaigns} for ${x.symbol}: "${title}"`, `Budget up to ${usdc(budget)} from the treasury, for ${target} new buyers`, 'Sealed bids 10 min, reveals 10 min, then holders vote; the campaign runs 7 days']);
    }
    default:
      throw new Error('unknown kind');
  }
}

/** Submits a transaction the user's wallet signed. Returns the signature once confirmed. */
export async function send(signedB64: string): Promise<string> {
  const raw = Buffer.from(signedB64, 'base64');
  const tx = VersionedTransaction.deserialize(raw);
  // Only our program's transactions go through here.
  const keys = tx.message.staticAccountKeys.map((k) => k.toBase58());
  if (!keys.includes(read.programId.toBase58())) throw new Error('not a Signalfire transaction');
  try {
    const sig = await connection.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 3 });
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    const r = await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
    if (r.value.err) throw new Error(`failed onchain: ${JSON.stringify(r.value.err)}`);
    return sig;
  } catch (e) {
    const logs = (e as { logs?: string[] }).logs ?? [];
    throw new Error(explain(logs) ?? (e as Error).message.split('\n')[0]);
  }
}

/** What a wallet holds, for the header and trade panels. */
export async function me(walletStr: string) {
  const wallet = new PublicKey(walletStr);
  const s = await snapshot();
  const quoteMint = s.config ? new PublicKey(s.config.quoteMint) : null;
  const bal = async (acct: PublicKey) => connection.getTokenAccountBalance(acct).then((r) => r.value.amount).catch(() => '0');
  const [sol, usdcBal, tokens] = await Promise.all([
    connection.getBalance(wallet),
    quoteMint ? bal(quoteAta(wallet, quoteMint)) : '0',
    Promise.all(s.startups.map(async (st) => ({ symbol: st.symbol, balance: await bal(tokenAta(wallet, new PublicKey(st.mint))), holder: st.council.some((m) => m.key === walletStr), founder: st.founder === walletStr }))),
  ]);
  return { wallet: walletStr, sol: String(sol), usdc: usdcBal, tokens, creator: s.creators.find((c) => c.wallet === walletStr) ?? null };
}
