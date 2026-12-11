// Offchain records under DATA_DIR: salts and pitches until reveal, vetting reports, evidence bundles, the activity wire.
// Everything that moves money or decides a winner is onchain; these files only explain it.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { config } from './config.ts';

function path(name: string): string {
  return join(config.dataDir, name);
}
export function read<T>(name: string, fallback: T): T {
  const p = path(name);
  if (!existsSync(p)) return fallback;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T;
  } catch {
    return fallback;
  }
}
export function write(name: string, value: unknown): void {
  const p = path(name);
  mkdirSync(dirname(p), { recursive: true });
  const tmp = `${p}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  renameSync(tmp, p);
}

export interface WireItem { at: number; who: string; what: string; tx?: string; kind: string; campaign?: number; startup?: string }
export function addWire(w: Omit<WireItem, 'at'>): void {
  const all = read<WireItem[]>('wire.json', []);
  all.unshift({ at: Date.now(), ...w });
  write('wire.json', all.slice(0, 400));
}
export const getWire = (): WireItem[] => read<WireItem[]>('wire.json', []);
