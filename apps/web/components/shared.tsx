'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Bot, ExternalLink, FileText, Wallet } from 'lucide-react';
import { units } from '@signalfire/core';
import { acctUrl, txUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApp } from './app-provider';
import { Badge, type Tone } from './ui/badge';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Skeleton } from './ui/skeleton';

// Small shared pieces: addresses and tx links, amounts, stat tiles, clocks, the AI badge, the wallet picker,
// the terms note.

export const short = (a: string): string => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** An address, named when the server knows it (the demo's agents), linked to the explorer. */
export function Acct({ a, full, className }: { a: string; full?: boolean; className?: string }) {
  const { state, account } = useApp();
  const name = state?.names[a];
  return (
    <a className={cn('font-mono text-[0.92em] text-muted-foreground decoration-dotted underline-offset-4 hover:text-foreground hover:underline break-all', className)} href={acctUrl(a)} target="_blank" rel="noreferrer" title={a}>
      {a === account ? 'you' : name ? <span className="font-sans">{name}</span> : full ? a : short(a)}
    </a>
  );
}

export function Tx({ sig, label }: { sig: string; label?: string }) {
  return (
    <a className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-primary" href={txUrl(sig)} target="_blank" rel="noreferrer" title={sig}>
      {label ?? `${sig.slice(0, 8)}…`}<ExternalLink className="size-3" />
    </a>
  );
}

/** USDC from base units (6 decimals). */
export const fmtUsdc = (raw: string | bigint, d = 2): string => units(BigInt(raw), 6, d);
/** Tokens from base units (6 decimals). */
export const fmtTokens = (raw: string | bigint, d = 2): string => units(BigInt(raw), 6, d);
/** A spot price (micro-USDC per whole token). */
export const fmtPrice = (raw: string | bigint): string => units(BigInt(raw), 6, 6);

export function Usdc({ v, d = 2, unit = true }: { v: string | bigint; d?: number; unit?: boolean }) {
  return <span className="num">{fmtUsdc(v, d)}{unit && <span className="ml-1 text-[0.82em] text-faint">USDC</span>}</span>;
}

export function Stat({ label, value, sub, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1 bg-surface px-4 py-3.5', className)}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-faint">{label}</span>
      <span className="num text-xl font-semibold tracking-tight">{value}</span>
      {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
    </div>
  );
}

export function StatGrid({ children, className, ...rest }: { children: ReactNode; className?: string; 'aria-label'?: string }) {
  return <div className={cn('grid gap-px overflow-hidden rounded-lg border bg-border', className)} {...rest}>{children}</div>;
}

export function Facts({ rows, className }: { rows: { k: ReactNode; v: ReactNode; strong?: boolean }[]; className?: string }) {
  return (
    <dl className={cn('grid text-[13px]', className)}>
      {rows.map((r, i) => (
        <div key={i} className={cn('flex items-baseline justify-between gap-4 border-b border-border/60 py-2 last:border-0', r.strong && 'font-medium')}>
          <dt className={r.strong ? 'text-foreground' : 'text-muted-foreground'}>{r.k}</dt>
          <dd className="num text-right">{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function flagTone(f: string): Tone {
  if (f === 'paid' || f === 'admitted') return 'positive';
  if (f.startsWith('held') || f === 'refused' || f === 'lookalike' || f === 'over_cap' || f === 'rate_limit' || f === 'revoked') return 'negative';
  if (f === 'burst' || f === 'new_payee') return 'warning';
  return 'neutral';
}

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function fmtLeft(ms: number): string {
  if (ms <= 0) return 'now';
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d`;
}

export function ago(t: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Who wrote a piece of text: Claude, or the plain template the server falls back to. */
export function WrittenBy({ model }: { model: string }) {
  if (model === 'template') return <Badge title="No AI credentials on the server: plain template text"><FileText className="size-3" />template</Badge>;
  return <Badge tone="info" title={`Written by ${model}. Words only: it decides nothing.`}><Bot className="size-3" />{model}</Badge>;
}

export function ConnectHint({ what }: { what: string }) {
  const { setConnectOpen, account } = useApp();
  if (account) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-border-strong bg-background px-3 py-2.5 text-[13px] text-muted-foreground">
      <span>Connect a Solana wallet (on devnet) to {what}.</span>
      <Button size="xs" onClick={() => setConnectOpen(true)}><Wallet />Connect</Button>
    </div>
  );
}

/** The wallet picker: every installed wallet that speaks the Wallet Standard. */
export function ConnectDialog() {
  const { connectOpen, setConnectOpen, connected } = useApp();
  const [list, setList] = useState<{ name: string; icon: string; wallet: unknown }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!connectOpen) return;
    let off: (() => void) | undefined;
    void import('@/lib/wallet').then((w) => {
      setList(w.listWallets());
      off = w.onWalletsChange(() => setList(w.listWallets()));
    });
    return () => off?.();
  }, [connectOpen]);
  const pick = async (name: string): Promise<void> => {
    setErr(null);
    const w = await import('@/lib/wallet');
    const found = w.listWallets().find((x) => x.name === name);
    if (!found) return;
    try { connected(await w.connect(found.wallet)); } catch (e) { setErr((e as Error).message || 'The wallet did not connect.'); }
  };
  return (
    <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
      <DialogContent>
        <DialogTitle className="text-lg font-semibold tracking-tight">Connect a wallet</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted-foreground">Switch your wallet to <strong className="text-foreground">devnet</strong>. Nothing here uses real money.</DialogDescription>
        <ul className="mt-5 grid gap-2">
          {list.map((w) => (
            <li key={w.name}>
              <button className="flex w-full cursor-pointer items-center gap-3 rounded-md border bg-background px-3 py-2.5 text-left text-sm hover:border-border-strong hover:bg-surface-2" onClick={() => void pick(w.name)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.icon} alt="" className="size-6 rounded" />{w.name}
              </button>
            </li>
          ))}
        </ul>
        {list.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No Solana wallet found in this browser. Install one such as Phantom, Solflare or Backpack, then reload.</p>}
        {err && <p className="mt-3 text-xs text-negative">{err}</p>}
        <p className="mt-5 text-xs leading-relaxed text-faint">
          You need a little devnet SOL for fees (<a className="underline" href="https://faucet.solana.com" target="_blank" rel="noreferrer">faucet.solana.com</a>) and devnet USDC to trade (<a className="underline" href="https://faucet.circle.com" target="_blank" rel="noreferrer">faucet.circle.com</a>, choose Solana devnet).
        </p>
      </DialogContent>
    </Dialog>
  );
}

export function Terms({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <aside role="note" className={cn('rounded-md border border-warning/25 bg-warning/[0.06] px-3 py-2 text-xs leading-relaxed text-muted-foreground', className)}>
      <strong className="font-medium text-warning">Not equity. Not a claim on revenue or the treasury. Devnet only.</strong>
      {!compact && <> An attention token’s trading fees can only fund the startup’s marketing campaigns, chosen by its holders and paid to vetted creators for measured results.</>}
    </aside>
  );
}

export function PageHeader({ eyebrow, title, children, aside }: { eyebrow?: ReactNode; title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-col gap-6 border-b pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <p className="mb-2 text-xs font-medium uppercase tracking-wider text-primary">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {children && <div className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-[15px]">{children}</div>}
      </div>
      {aside}
    </header>
  );
}

export function NeedState({ children }: { children: ReactNode }) {
  const { state, stateError } = useApp();
  if (state) return <>{children}</>;
  if (stateError) {
    return <div className="rounded-lg border border-negative/30 bg-negative/5 p-6 text-sm text-negative">Couldn’t reach the Signalfire server ({stateError}). Retrying.</div>;
  }
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Reading the chain">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      <Skeleton className="h-72" />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">{children}</p>;
}
