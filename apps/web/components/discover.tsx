'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ShieldCheck, ShieldQuestion, X } from 'lucide-react';
import { SUPPLY } from '@signalfire/core';
import type { Startup } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApp } from './app-provider';
import { Acct, NeedState, PageHeader, Terms, fmtPrice, fmtUsdc } from './shared';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardHeader } from './ui/card';
import { Input } from './ui/input';
import { Table, Td, Th, Tr } from './ui/table';

// Discovery and comparison for onchain startup fundraising: every startup with its team evidence and its market side
// by side. Sorting ranks by one plain number at a time; nothing here is a score or a recommendation.

type Col = { key: string; label: string; title: string; get: (s: Startup) => number | null; fmt: (v: number | null, s: Startup) => React.ReactNode; group: 'evidence' | 'market' };
const n = (v: number | null): string => (v === null ? '—' : v.toLocaleString());
const COLS: Col[] = [
  { key: 'acct', group: 'evidence', label: 'GitHub age', title: 'Age of the founder’s claimed GitHub account, in days', get: (s) => s.evidence.local?.signals.accountAgeDays ?? null, fmt: (v) => (v === null ? '—' : `${n(v)}d`) },
  { key: 'commits', group: 'evidence', label: 'Commits 90d', title: 'Commits on the repository’s default branch in the last 90 days', get: (s) => s.evidence.local?.signals.commits90d ?? null, fmt: n },
  { key: 'releases', group: 'evidence', label: 'Releases', title: 'Published releases', get: (s) => s.evidence.local?.signals.releases ?? null, fmt: n },
  { key: 'contrib', group: 'evidence', label: 'Contributors', title: 'Contributors to the repository', get: (s) => s.evidence.local?.signals.contributors ?? null, fmt: n },
  { key: 'wallet', group: 'evidence', label: 'Wallet txs', title: 'Transactions touching the founder wallet on devnet (capped at 1,000)', get: (s) => s.evidence.local?.signals.walletTxs ?? null, fmt: n },
  { key: 'price', group: 'market', label: 'Price', title: 'Spot price, USDC per token', get: (s) => Number(s.price), fmt: (_, s) => fmtPrice(s.price) },
  { key: 'circ', group: 'market', label: 'Sold', title: 'Share of the supply bought from the curve', get: (s) => Number((BigInt(s.circulating) * 10000n) / SUPPLY) / 100, fmt: (v) => `${v}%` },
  { key: 'buyers', group: 'market', label: 'Buyers', title: 'Wallets that have bought', get: (s) => s.buyers, fmt: n },
  { key: 'volume', group: 'market', label: 'Volume', title: 'USDC traded', get: (s) => Number(s.volume), fmt: (_, s) => fmtUsdc(s.volume) },
  { key: 'paid', group: 'market', label: 'Paid to creators', title: 'USDC paid from the marketing treasury for results', get: (s) => Number(s.paid), fmt: (_, s) => fmtUsdc(s.paid, 4) },
];

export function Discover() {
  return <NeedState><Inner /></NeedState>;
}

function Inner() {
  const { state } = useApp();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: 'commits', dir: -1 });
  const [q, setQ] = useState('');
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const rows = useMemo(() => {
    const col = COLS.find((c) => c.key === sort.key)!;
    return state!.startups
      .filter((s) => s.open)
      .filter((s) => !onlyVerified || s.evidence.local?.signals.linkVerified)
      .filter((s) => !q || `${s.symbol} ${s.name} ${s.pitch}`.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => {
        const x = col.get(a), y = col.get(b);
        if (x === null && y === null) return 0;
        if (x === null) return 1; // missing evidence sorts last either way
        if (y === null) return -1;
        return (x - y) * sort.dir;
      });
  }, [state, sort, q, onlyVerified]);
  const toggle = (sym: string): void => setPicked((p) => (p.includes(sym) ? p.filter((x) => x !== sym) : p.length >= 3 ? [...p.slice(1), sym] : [...p, sym]));
  const head = (c: Col) => (
    <Th key={c.key} className="text-right" title={c.title}>
      <button className={cn('inline-flex cursor-pointer items-center gap-1 hover:text-foreground', sort.key === c.key && 'text-foreground')}
        onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? ((-s.dir) as 1 | -1) : -1 }))}>
        {c.label}{sort.key === c.key && (sort.dir === -1 ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </Th>
  );

  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Discover" title="Compare startups by what they’ve shipped">
        The team’s public record next to the token’s market. Every evidence number comes from a source you can open on the
        startup’s Evidence tab. Sort by one column at a time; Signalfire doesn’t rank or recommend.
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Input placeholder="Search name or pitch" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-64" aria-label="Search" />
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={onlyVerified} onChange={(e) => setOnlyVerified(e.target.checked)} className="accent-[var(--primary)]" />
          Only repositories that name their token
        </label>
        <span className="ml-auto text-xs text-faint">Tick up to 3 rows to compare</span>
      </div>

      <Card>
        <Table>
          <thead>
            <tr>
              <Th className="w-8"><span className="sr-only">Compare</span></Th>
              <Th>Startup</Th>
              <Th>Repo link</Th>
              {COLS.filter((c) => c.group === 'evidence').map(head)}
              {COLS.filter((c) => c.group === 'market').map(head)}
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const ev = s.evidence.local;
              return (
                <Tr key={s.symbol} className={cn(picked.includes(s.symbol) && 'bg-primary/[0.05]')}>
                  <Td><input type="checkbox" aria-label={`Compare ${s.symbol}`} checked={picked.includes(s.symbol)} onChange={() => toggle(s.symbol)} className="accent-[var(--primary)]" /></Td>
                  <Td>
                    <Link href={`/s/${s.symbol}`} className="group grid">
                      <span className="flex items-center gap-2"><Badge tone="primary" className="font-mono">{s.symbol}</Badge><span className="font-medium group-hover:text-primary">{s.name}</span></span>
                      <span className="mt-0.5 line-clamp-1 max-w-72 text-xs text-muted-foreground">{s.pitch}</span>
                    </Link>
                  </Td>
                  <Td>{!ev ? <span className="text-xs text-faint">no evidence</span> : ev.signals.linkVerified ? <Badge tone="positive"><ShieldCheck className="size-3" />verified</Badge> : <Badge><ShieldQuestion className="size-3" />{s.repo ? 'claimed' : 'none'}</Badge>}</Td>
                  {COLS.map((c) => <Td key={c.key} className={cn('text-right', c.group === 'evidence' && c.get(s) === null && 'text-faint')}>{c.fmt(c.get(s), s)}</Td>)}
                  <Td className="text-right"><Button size="xs" variant="outline" asChild><Link href={`/s/${s.symbol}`}>Trade</Link></Button></Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
        {rows.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted-foreground">No startup matches.</p>}
      </Card>

      {picked.length >= 2 && <Compare symbols={picked} onRemove={toggle} />}
      <Terms />
    </div>
  );
}

function Compare({ symbols, onRemove }: { symbols: string[]; onRemove: (s: string) => void }) {
  const { state } = useApp();
  const list = symbols.map((s) => state!.startups.find((x) => x.symbol === s)).filter(Boolean) as Startup[];
  const rows: { k: string; v: (s: Startup) => React.ReactNode }[] = [
    { k: 'Repository names this token', v: (s) => (s.evidence.local ? (s.evidence.local.signals.linkVerified ? 'yes' : 'no') : '—') },
    { k: 'Repository', v: (s) => (s.repo ? <a className="hover:text-primary" href={`https://github.com/${s.repo}`} target="_blank" rel="noreferrer">{s.repo}</a> : 'none claimed') },
    ...COLS.filter((c) => c.group === 'evidence').map((c) => ({ k: c.title, v: (s: Startup) => c.fmt(c.get(s), s) })),
    { k: 'Repository age, days', v: (s) => n(s.evidence.local?.signals.repoAgeDays ?? null) },
    { k: 'Days since the last release', v: (s) => n(s.evidence.local?.signals.lastReleaseDays ?? null) },
    { k: 'Evidence built', v: (s) => (s.evidence.local ? new Date(s.evidence.local.builtAt).toLocaleDateString() : '—') },
    { k: 'Evidence pinned onchain', v: (s) => (s.evidence.hash && !/^0+$/.test(s.evidence.hash) ? (s.evidence.local?.hash === s.evidence.hash ? 'yes, matches' : 'yes, older version') : 'no') },
    ...COLS.filter((c) => c.group === 'market').map((c) => ({ k: c.title, v: (s: Startup) => c.fmt(c.get(s), s) })),
    { k: 'Treasury free for campaigns', v: (s) => `${fmtUsdc(s.available, 4)} USDC` },
    { k: 'Holders’ council', v: (s) => s.council.length },
    { k: 'Founder wallet', v: (s) => <Acct a={s.founder} /> },
  ];
  return (
    <Card>
      <CardHeader title="Side by side" description="The same facts for each startup, from the same sources" />
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b">
              <th className="px-4 py-2.5 text-left text-xs font-medium text-faint" />
              {list.map((s) => (
                <th key={s.symbol} className="px-4 py-2.5 text-left">
                  <span className="flex items-center gap-2">
                    <Link href={`/s/${s.symbol}?tab=evidence`} className="font-medium hover:text-primary">{s.name}</Link>
                    <button onClick={() => onRemove(s.symbol)} aria-label={`Remove ${s.symbol}`} className="cursor-pointer text-faint hover:text-foreground"><X className="size-3.5" /></button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2 text-muted-foreground">{r.k}</td>
                {list.map((s) => <td key={s.symbol} className="num px-4 py-2">{r.v(s)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
