// A cached read of every program account, refreshed at most every few seconds. Shapes are plain JSON (bigints and
// keys as strings) so the API can send them as they are.
import type { Program } from '@coral-xyz/anchor';
import { PublicKey } from '@solana/web3.js';
import { pricePerToken } from '@signalfire/core';
import { pdas, phaseOf, statusOf, PROGRAM_ID, type Signalfire } from '@signalfire/sdk';
import { connection, read } from './chain.ts';

const s = (v: { toString(): string }) => v.toString();
const hex = (b: number[] | Uint8Array) => Buffer.from(b).toString('hex');

type Acc<N extends keyof Program<Signalfire>['account']> = { publicKey: PublicKey; account: Awaited<ReturnType<Program<Signalfire>['account'][N]['fetch']>> };

/** Retries 429s from public RPC with backoff. */
export async function retry<T>(fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries - 1 || !/429|Too Many/i.test(String((e as Error).message))) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

/** One getProgramAccounts call, decoded by each account type's discriminator (public RPC rate-limits this call). */
async function all() {
  const raw = await retry(() => connection.getProgramAccounts(PROGRAM_ID));
  const by = new Map<string, { publicKey: PublicKey; account: unknown }[]>();
  for (const a of read.idl.accounts) by.set(a.name.toLowerCase(), []);
  for (const { pubkey, account } of raw) {
    const d = account.data.subarray(0, 8);
    const def = read.idl.accounts.find((a) => Buffer.from(a.discriminator).equals(d));
    if (!def) continue;
    try {
      by.get(def.name.toLowerCase())!.push({ publicKey: pubkey, account: read.coder.accounts.decode(def.name, account.data) });
    } catch {
      // an account of an older layout: skip it
    }
  }
  const get = <N extends keyof Program<Signalfire>['account']>(name: string) => (by.get(name.toLowerCase()) ?? []) as Acc<N>[];
  return {
    config: get<'config'>('Config')[0]?.account ?? null,
    registry: get<'registry'>('Registry')[0]?.account ?? null,
    startups: get<'startup'>('Startup'),
    campaigns: get<'campaign'>('Campaign'),
    bids: get<'bid'>('Bid'),
    creators: get<'creator'>('Creator'),
    audit: get<'auditEntry'>('AuditEntry'),
    rings: get<'tradeRing'>('TradeRing'),
  };
}

export async function load() {
  const { config: configAcc, registry, startups, campaigns, bids, creators, audit, rings } = await all();
  const symbolOf = new Map(startups.map((x) => [x.publicKey.toBase58(), x.account.symbol]));
  return {
    at: Date.now(),
    config: configAcc && {
      admin: s(configAcc.admin),
      quoteMint: s(configAcc.quoteMint),
      scouts: configAcc.scouts.map(s),
      startups: configAcc.startups,
      campaigns: configAcc.campaigns,
      auditLen: s(configAcc.auditLen),
    },
    registry: registry?.names ?? [],
    startups: startups
      .map(({ publicKey, account: a }) => ({
        address: s(publicKey),
        id: a.id,
        symbol: a.symbol,
        name: a.name,
        pitch: a.pitch,
        founder: s(a.founder),
        mint: s(a.mint),
        github: a.github,
        repo: a.repo,
        open: a.open,
        created: Number(a.created),
        constraints: {
          campaignCap: s(a.constraints.campaignCap),
          maxPayout: s(a.constraints.maxPayout),
          payoutsPerHour: a.constraints.payoutsPerHour,
          minBidBps: a.constraints.minBidBps,
          minHolderTokens: s(a.constraints.minHolderTokens),
        },
        circulating: s(a.circulating),
        price: pricePerToken(BigInt(s(a.circulating))).toString(),
        reserve: s(a.reserve),
        volume: s(a.volume),
        trades: s(a.trades),
        buyers: a.buyers,
        feesIn: s(a.feesIn),
        forfeited: s(a.forfeited),
        available: s(a.available),
        committed: s(a.committed),
        paid: s(a.paid),
        bondsHeld: s(a.bondsHeld),
        council: a.council.map((m) => ({ key: s(m.key), joined: Number(m.joined) })),
        evidence: { hash: hex(a.evidenceHash), uri: a.evidenceUri, at: Number(a.evidenceTs) },
        vaults: {
          supply: s(pdas.supply(publicKey)),
          reserve: s(pdas.reserve(publicKey)),
          treasury: s(pdas.treasury(publicKey)),
        },
      }))
      .sort((x, y) => x.id - y.id),
    campaigns: campaigns
      .map(({ publicKey, account: c }) => ({
        address: s(publicKey),
        id: c.id,
        startup: symbolOf.get(s(c.startup)) ?? s(c.startup),
        title: c.title,
        brief: c.brief,
        target: c.target,
        budget: s(c.budget),
        created: Number(c.created),
        commitEnd: Number(c.commitEnd),
        revealEnd: Number(c.revealEnd),
        duration: Number(c.duration),
        phase: phaseOf(c.phase),
        winner: c.winner.equals(PublicKey.default) ? null : s(c.winner),
        price: s(c.price),
        proposed: Number(c.proposed),
        councilSize: c.councilSize,
        yes: c.yes,
        no: c.no,
        voters: c.voters.map(s),
        funded: Number(c.funded),
        deadline: Number(c.deadline),
        results: c.results,
        paid: s(c.paid),
        milestonesPaid: c.milestonesPaid,
        bids: bids
          .filter((b) => b.account.campaign === c.id)
          .map(({ publicKey: bk, account: b }) => ({
            address: s(bk),
            creator: s(b.creator),
            hash: hex(b.hash),
            committed: Number(b.committed),
            revealed: b.revealed,
            price: s(b.price),
            pitchHash: hex(b.pitchHash),
            credible: b.credible,
          })),
      }))
      .sort((x, y) => x.id - y.id),
    creators: creators.map(({ publicKey, account: c }) => ({
      address: s(publicKey),
      wallet: s(c.wallet),
      name: c.name,
      profileHash: hex(c.profileHash),
      reportHash: hex(c.reportHash),
      status: statusOf(c.status),
      applied: Number(c.applied),
      won: c.won,
      completed: c.completed,
      missed: c.missed,
      results: c.results,
      paidTotal: s(c.paidTotal),
      payouts: c.payouts,
    })),
    audit: audit
      .map(({ publicKey, account: e }) => ({
        address: s(publicKey),
        index: Number(e.index),
        ts: Number(e.ts),
        kind: e.kind === 0 ? 'payout' : 'admission',
        startup: e.startup.equals(PublicKey.default) ? null : (symbolOf.get(s(e.startup)) ?? s(e.startup)),
        campaign: e.campaign === 0xffffffff ? null : e.campaign,
        milestone: e.milestone,
        payee: s(e.payee),
        amount: s(e.amount),
        outcome: e.outcome,
        flags: e.flags,
      }))
      .sort((x, y) => x.index - y.index),
    trades: Object.fromEntries(
      rings.map(({ account: r }) => {
        const n = r.len;
        const out = [];
        for (let i = 0; i < n; i++) {
          const t = r.trades[(r.head - n + i + r.trades.length) % r.trades.length];
          out.push({
            trader: s(t.trader),
            ts: Number(t.ts),
            tokens: s(t.tokens),
            usdc: s(t.usdc),
            fee: s(t.fee),
            price: s(t.price),
            campaign: t.campaign === 0xffffffff ? null : t.campaign,
            kind: t.kind === 0 ? 'buy' : 'sell',
          });
        }
        return [symbolOf.get(s(r.startup)) ?? s(r.startup), out];
      }),
    ),
  };
}

export type Snapshot = Awaited<ReturnType<typeof load>>;

let cached: { at: number; value: Promise<Snapshot> } | null = null;
export function snapshot(maxAgeMs = 4000): Promise<Snapshot> {
  if (!cached || Date.now() - cached.at > maxAgeMs) {
    const value = load();
    cached = { at: Date.now(), value };
    value.catch(() => {
      cached = null;
    });
  }
  return cached.value;
}
export function invalidate(): void {
  cached = null;
}
