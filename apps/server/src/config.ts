import { homedir } from 'node:os';
import { join } from 'node:path';

const home = homedir();
export const config = {
  port: Number(process.env.API_PORT ?? 8872),
  rpc: process.env.RPC_URL ?? 'https://api.devnet.solana.com',
  cluster: 'devnet' as const,
  /** Where this server publishes evidence bundles; pinned onchain as the bundle URI. */
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:8871').replace(/\/$/, ''),
  dataDir: process.env.DATA_DIR ?? join(process.cwd(), '../../data'),
  /** Keys never live in the repo. */
  keys: {
    operator: process.env.OPERATOR_KEY ?? join(home, '.config/solana/id.json'),
    scout: process.env.SCOUT_KEY ?? join(home, '.config/solana/signalfire-scout.json'),
    agentsDir: process.env.AGENTS_DIR ?? join(home, '.config/solana/signalfire-agents'),
  },
  githubToken: process.env.GITHUB_TOKEN ?? '',
  agents: process.env.AGENTS !== '0',
  tickMs: Number(process.env.TICK_MS ?? 20_000),
};

export const explorer = (kind: 'tx' | 'address', id: string): string => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;
