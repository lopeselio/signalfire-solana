'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldQuestion } from 'lucide-react';
import { SUPPLY } from '@signalfire/core';
import { api, type StartupDetail } from '@/lib/api';
import { useApp } from '../app-provider';
import { Acct, NeedState, Stat, StatGrid, fmtPrice, fmtTokens, fmtUsdc } from '../shared';
import { Badge } from '../ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { Evidence } from './evidence';
import { Market } from './market';
import { AuditLog, Treasury } from './treasury';

// A startup: its market, its team evidence (for investors), its treasury and campaigns, and its audit log.

const TABS = ['market', 'evidence', 'treasury', 'audit'] as const;
type Tab = (typeof TABS)[number];

export function StartupPage({ symbol }: { symbol: string }) {
  return <NeedState><Inner symbol={symbol} /></NeedState>;
}

function Inner({ symbol }: { symbol: string }) {
  const { state } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(initial && TABS.includes(initial) ? initial : 'market');
  const [detail, setDetail] = useState<StartupDetail | null>(null);
  useEffect(() => {
    let on = true;
    const load = (): void => { api<StartupDetail>(`/startup/${symbol}`).then((d) => on && setDetail(d)).catch(() => undefined); };
    load();
    const t = setInterval(load, 6000);
    return () => { on = false; clearInterval(t); };
  }, [symbol]);

  const s = state!.startups.find((x) => x.symbol === symbol);
  if (!s) return <div className="rounded-lg border p-8 text-sm text-muted-foreground">There is no startup “{symbol}” on Signalfire.</div>;
  const circ = BigInt(s.circulating);
  const pct = Number((circ * 10000n) / SUPPLY) / 100;
  const ev = s.evidence.local;
  const change = (v: string): void => {
    setTab(v as Tab);
    const q = new URLSearchParams(params.toString());
    if (v === 'market') q.delete('tab'); else q.set('tab', v);
    router.replace(`/s/${symbol}${q.size ? `?${q}` : ''}`, { scroll: false });
  };

  return (
    <div className="grid gap-6">
      <header className="grid gap-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="grid size-12 shrink-0 place-items-center rounded-lg border bg-surface-2 text-lg font-semibold text-primary">{s.name.slice(0, 1)}</div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{s.name}</h1>
                <Badge tone="primary" className="font-mono">{s.symbol}</Badge>
                {!s.open && <Badge tone="warning">market not open</Badge>}
                {ev && (ev.signals.linkVerified
                  ? <Badge tone="positive" title="The repository names this token's mint"><ShieldCheck className="size-3" />repo verified</Badge>
                  : <Badge title="The repository does not name this token's mint (or there is none)"><ShieldQuestion className="size-3" />repo unverified</Badge>)}
              </div>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{s.pitch}</p>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-faint">
                <span>Founder <Acct a={s.founder} /></span>
                <span>Mint <Acct a={s.mint} /></span>
                {s.repo && <a className="text-muted-foreground hover:text-foreground" href={`https://github.com/${s.repo}`} target="_blank" rel="noreferrer">github.com/{s.repo}</a>}
              </p>
            </div>
          </div>
          <div className="md:text-right">
            <p className="text-[11px] font-medium uppercase tracking-wide text-faint">Spot price</p>
            <p className="num text-3xl font-semibold tracking-tight">{fmtPrice(s.price)} <span className="text-base font-normal text-muted-foreground">USDC</span></p>
          </div>
        </div>
        <StatGrid className="grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="Circulating" value={`${pct}%`} sub={`${fmtTokens(circ, 0)} of 1,000,000`} />
          <Stat label="Curve reserve" value={fmtUsdc(s.reserve)} sub="USDC, backs every sell" />
          <Stat label="Treasury free" value={fmtUsdc(s.available)} sub="USDC for campaigns" />
          <Stat label="Fees in" value={fmtUsdc(s.feesIn, 4)} sub="USDC, 2% of each trade" />
          <Stat label="Buyers" value={s.buyers} sub={`${s.trades} trades`} />
          <Stat label="Holders’ council" value={s.council.length} sub="one holder, one vote" />
        </StatGrid>
      </header>

      <Tabs value={tab} onValueChange={change}>
        <TabsList>
          <TabsTrigger value="market">Market</TabsTrigger>
          <TabsTrigger value="evidence">Evidence</TabsTrigger>
          <TabsTrigger value="treasury">Treasury &amp; campaigns</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>
        <TabsContent value="market" className="pt-6"><Market s={s} trades={detail?.trades ?? null} /></TabsContent>
        <TabsContent value="evidence" className="pt-6"><Evidence s={s} /></TabsContent>
        <TabsContent value="treasury" className="pt-6"><Treasury s={s} campaigns={detail?.campaigns ?? null} /></TabsContent>
        <TabsContent value="audit" className="pt-6"><AuditLog s={s} rows={detail?.audit ?? null} /></TabsContent>
      </Tabs>
    </div>
  );
}
