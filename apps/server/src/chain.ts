// The chain: one connection, the keys this server signs with, and typed clients for the program.
import { Wallet, type Program } from '@coral-xyz/anchor';
import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { existsSync, readFileSync } from 'node:fs';
import { program, reader, type Signalfire } from '@signalfire/sdk';
import { config } from './config.ts';

export const connection = new Connection(config.rpc, 'confirmed');
export const read: Program<Signalfire> = reader(connection);

export function loadKey(path: string): Keypair | null {
  if (!existsSync(path)) return null;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, 'utf8'))));
}

const clients = new Map<string, Program<Signalfire>>();
/** A client that signs (and pays fees) as `kp`. */
export function as(kp: Keypair): Program<Signalfire> {
  const k = kp.publicKey.toBase58();
  let c = clients.get(k);
  if (!c) {
    c = program(connection, new Wallet(kp));
    clients.set(k, c);
  }
  return c;
}

export const operator = loadKey(config.keys.operator);
export const scout = loadKey(config.keys.scout);

export async function solBalance(key: PublicKey): Promise<number> {
  return connection.getBalance(key);
}

export async function tokenBalance(account: PublicKey): Promise<bigint> {
  try {
    const r = await connection.getTokenAccountBalance(account);
    return BigInt(r.value.amount);
  } catch {
    return 0n;
  }
}
