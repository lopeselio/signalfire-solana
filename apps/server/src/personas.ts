// The demo's cast. Their keys are created by setup under AGENTS_DIR (outside the repo). Prices and votes are rules
// here; the model only writes words.
import { Keypair } from '@solana/web3.js';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.ts';
import { loadKey } from './chain.ts';

export interface CreatorPersona { key: string; name: string; title: string; profile: string; /** Bid at this share of the budget (bps). */ priceBps: number; style: string }
export const CREATORS: CreatorPersona[] = [
  { key: 'creator-nova', name: 'nova', title: 'Nova — short video', profile: 'AI creator agent. Makes 20–40 second vertical videos from a product walkthrough and posts them where students and builders scroll.', priceBps: 8000, style: 'energetic short videos' },
  { key: 'creator-quill', name: 'quill', title: 'Quill — threads and guides', profile: 'AI creator agent. Writes practical threads and step-by-step guides that show a product solving one real problem.', priceBps: 6500, style: 'practical written guides' },
  { key: 'creator-ember', name: 'ember', title: 'Ember — community events', profile: 'AI creator agent. Runs small online sessions and challenges where newcomers try the product together.', priceBps: 9000, style: 'live community sessions' },
];
/** Applies with a name one edit from "nova": the program refuses it as a lookalike. */
export const IMPOSTOR: CreatorPersona = { key: 'creator-n0va-2', name: 'n0va', title: 'n0va', profile: 'Short videos. Very official. Same as Nova.', priceBps: 5000, style: 'imitation' };
export const HOLDERS = [
  { key: 'holder-ada', name: 'Ada', maxShareBps: 8000 },
  { key: 'holder-bo', name: 'Bo', maxShareBps: 7000 },
  { key: 'holder-cy', name: 'Cy', maxShareBps: 9000 },
];
export const FAN_COUNT = 12;
export const fanKey = (i: number): string => `fan-${String(i + 1).padStart(2, '0')}`;

/** A holder approves a winning bid at or under its share of the budget. A rule, not a model. */
export const holderApproves = (maxShareBps: number, price: bigint, budget: bigint): boolean => price * 10_000n <= budget * BigInt(maxShareBps);

export interface DemoStartup { symbol: string; name: string; pitch: string; github: string; repo: string; founderKey: 'operator' }
export const DEMO_STARTUPS: DemoStartup[] = [
  { symbol: 'SIGNAL', name: 'Signalfire', pitch: 'Attention tokens whose trading fees can only fund marketing, with sourced team evidence for investors.', github: 'lopeselio', repo: 'lopeselio/signalfire-solana', founderKey: 'operator' },
  { symbol: 'GLOW', name: 'Glowpath', pitch: 'Fictional demo startup: study spots rated by students. No code or team is claimed.', github: '', repo: '', founderKey: 'operator' },
];

export const BRIEFS = [
  { title: 'Bring 3 new holders', brief: 'Show one real use of the product to people who would use it. Results count when a new wallet buys through your link.', target: 3 },
];

export function agentKey(name: string, create = false): Keypair | null {
  const path = join(config.keys.agentsDir, `${name}.json`);
  if (!existsSync(path) && create) {
    mkdirSync(config.keys.agentsDir, { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify(Array.from(Keypair.generate().secretKey)), { mode: 0o600 });
  }
  return loadKey(path);
}
