'use client';
// Wallets through the Wallet Standard: any installed Solana wallet that registers itself (Phantom, Solflare,
// Backpack, …) shows up here. The app never sees a key. The server builds and simulates each transaction
// (/api/tx); the wallet shows it and signs; the server submits the signed bytes (/api/send).
import { getWallets } from '@wallet-standard/app';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import { SolanaSignTransaction, type SolanaSignTransactionFeature } from '@solana/wallet-standard-features';

export const CHAIN = 'solana:devnet' as const;
const CONNECT = 'standard:connect';
const DISCONNECT = 'standard:disconnect';
const EVENTS = 'standard:events';

type ConnectFeature = { [CONNECT]: { connect(input?: { silent?: boolean }): Promise<{ accounts: readonly WalletAccount[] }> } };
type DisconnectFeature = { [DISCONNECT]: { disconnect(): Promise<void> } };
type EventsFeature = { [EVENTS]: { on(event: 'change', cb: (p: { accounts?: readonly WalletAccount[] }) => void): () => void } };

export interface Usable { wallet: Wallet; name: string; icon: string }

/** Wallets that can connect and sign Solana transactions. */
export function listWallets(): Usable[] {
  return getWallets()
    .get()
    .filter((w) => CONNECT in w.features && SolanaSignTransaction in w.features && w.chains.some((c) => c.startsWith('solana:')))
    .map((w) => ({ wallet: w, name: w.name, icon: w.icon }));
}

/** Re-renders when a wallet registers after the page loaded. */
export function onWalletsChange(cb: () => void): () => void {
  const api = getWallets();
  const a = api.on('register', cb);
  const b = api.on('unregister', cb);
  return () => { a(); b(); };
}

let current: { wallet: Wallet; account: WalletAccount } | null = null;
const KEY = 'signalfire.wallet';

export async function connect(w: Wallet, silent = false): Promise<string> {
  const { accounts } = await (w.features as unknown as ConnectFeature)[CONNECT].connect(silent ? { silent: true } : undefined);
  const account = accounts.find((a) => a.chains.some((c) => c.startsWith('solana:'))) ?? accounts[0];
  if (!account) throw new Error('The wallet returned no account.');
  current = { wallet: w, account };
  try { localStorage.setItem(KEY, w.name); } catch { /* private window */ }
  return account.address;
}

/** Reconnect silently to the wallet used last time, if it allows. */
export async function restore(): Promise<string | null> {
  let name: string | null = null;
  try { name = localStorage.getItem(KEY); } catch { return null; }
  const w = name ? listWallets().find((x) => x.name === name) : undefined;
  if (!w) return null;
  try { return await connect(w.wallet, true); } catch { return null; }
}

export async function disconnect(): Promise<void> {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  const w = current?.wallet;
  current = null;
  if (w && DISCONNECT in w.features) await (w.features as unknown as DisconnectFeature)[DISCONNECT].disconnect().catch(() => undefined);
}

export function onAccountChange(cb: (address: string | null) => void): () => void {
  const w = current?.wallet;
  if (!w || !(EVENTS in w.features)) return () => undefined;
  return (w.features as unknown as EventsFeature)[EVENTS].on('change', ({ accounts }) => {
    if (!accounts) return;
    const a = accounts[0];
    if (current && a) current = { wallet: current.wallet, account: a };
    cb(a?.address ?? null);
  });
}

const b64 = {
  decode: (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  encode: (b: Uint8Array): string => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); },
};

/** The wallet signs a serialized transaction (base64); returns the signed bytes (base64). */
export async function signTransaction(txB64: string): Promise<string> {
  if (!current) throw new Error('Connect a wallet first.');
  const feature = (current.wallet.features as unknown as SolanaSignTransactionFeature)[SolanaSignTransaction];
  const [out] = await feature.signTransaction({ account: current.account, transaction: b64.decode(txB64), chain: CHAIN });
  return b64.encode(out.signedTransaction);
}
