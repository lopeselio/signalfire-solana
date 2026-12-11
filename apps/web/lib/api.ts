// The server API (apps/server/src/main.ts), proxied under /api. Everything shown is read from Solana devnet by the
// server, plus the offchain explanations (pitches after reveal, vetting notes, evidence bundles).

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, body === undefined
    ? { cache: 'no-store' }
    : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? `HTTP ${res.status}`), { status: res.status, data });
  return data;
}

export interface Constraints { campaignCap: string; maxPayout: string; payoutsPerHour: number; minBidBps: number; minHolderTokens: string }
export interface Signals {
  linkVerified: boolean; accountAgeDays: number | null; repoAgeDays: number | null; commits90d: number | null; releases: number | null;
  lastReleaseDays: number | null; contributors: number | null; walletAgeDays: number | null; walletTxs: number | null;
}
export interface EvidenceRef {
  hash: string; uri: string; at: number;
  local: { hash: string; builtAt: string; signals: Signals; items: number; model: string; tx: string | null } | null;
}
export interface Startup {
  address: string; id: number; symbol: string; name: string; pitch: string; founder: string; mint: string; github: string; repo: string;
  open: boolean; created: number; constraints: Constraints; circulating: string; price: string; reserve: string; volume: string; trades: string;
  buyers: number; feesIn: string; forfeited: string; available: string; committed: string; paid: string; bondsHeld: string;
  council: { key: string; joined: number }[]; evidence: EvidenceRef; vaults: { supply: string; reserve: string; treasury: string };
}
export interface Bid { address: string; creator: string; hash: string; committed: number; revealed: boolean; price: string; pitchHash: string; credible: boolean }
export type Phase = 'bidding' | 'voting' | 'running' | 'completed' | 'expired' | 'rejected' | 'noWinner';
export interface Campaign {
  address: string; id: number; startup: string; title: string; brief: string; target: number; budget: string; created: number;
  commitEnd: number; revealEnd: number; duration: number; phase: Phase; winner: string | null; price: string; proposed: number;
  councilSize: number; yes: number; no: number; voters: string[]; funded: number; deadline: number; results: number; paid: string;
  milestonesPaid: number; bids: Bid[]; pitches: Record<string, { pitch: string; model: string }>;
}
export interface Vetting { report: { summary: string; strengths: string[]; risks: string[]; fit: number }; reportHash: string; model: string; at: number }
export interface Creator {
  address: string; wallet: string; name: string; profileHash: string; reportHash: string; status: 'applied' | 'admitted' | 'refused' | 'revoked';
  applied: number; won: number; completed: number; missed: number; results: number; paidTotal: string; payouts: number; vetting: Vetting | null;
}
export interface State {
  at: number; cluster: string; terms: string;
  config: { admin: string; quoteMint: string; scouts: string[]; startups: number; campaigns: number; auditLen: string } | null;
  names: Record<string, string>;
  startups: Startup[]; campaigns: Campaign[]; creators: Creator[];
  totals: { feesIn: string; available: string; committed: string; paid: string; volume: string; paidToFounders: string; campaignsFunded: number; campaignsCompleted: number; results: number; costPerResult: string | null };
}
export interface Trade { trader: string; ts: number; tokens: string; usdc: string; fee: string; price: string; campaign: number | null; kind: 'buy' | 'sell' }
export interface AuditEntry {
  address: string; index: number; ts: number; kind: 'payout' | 'admission'; startup: string | null; campaign: number | null; milestone: number;
  payee: string; amount: string; outcome: number; flags: number; outcomeName: string; flagNames: string[];
}
export interface StartupDetail { startup: Startup; trades: Trade[]; campaigns: Campaign[]; audit: AuditEntry[] }
export interface WireItem { at: number; who: string; what: string; tx?: string; url: string | null; kind: string; campaign?: number }
export interface Me {
  wallet: string; sol: string; usdc: string;
  tokens: { symbol: string; balance: string; holder: boolean; founder: boolean }[];
  creator: Creator | null;
}
export interface Item { id: string; source: string; label: string; value: string | number | boolean | null; url: string; fetchedAt: string }
export interface Sentence { text: string; kind: 'fact' | 'inference'; cites: string[] }
export interface EvidenceBundle {
  bundle: {
    version: 1; startup: string; mint: string; founder: string; github: string; repo: string; builtAt: string;
    items: Item[]; signals: Signals; summary: { sentences: Sentence[]; model: string }; limits: string[];
  };
  hash: string; uri: string; tx?: string;
}
export interface Built { tx: string; summary: string[]; logs: string[]; units: number | null }

const CLUSTER = '?cluster=devnet';
export const txUrl = (sig: string): string => `https://explorer.solana.com/tx/${sig}${CLUSTER}`;
export const acctUrl = (a: string): string => `https://explorer.solana.com/address/${a}${CLUSTER}`;
