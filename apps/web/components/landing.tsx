'use client';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, FileSearch, Gavel, Landmark, Megaphone, Vote } from 'lucide-react';
import { useApp } from './app-provider';
import { NeedState, Stat, StatGrid, Terms, fmtUsdc } from './shared';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Wire } from './wire';

// The landing: the pitch, where every trading fee went (free / reserved / paid / founders: 0), live totals, how the
// loop works, and the agents' live activity.

function TreasuryCard() {
  const { state } = useApp();
  const t = state!.totals;
  const free = Number(t.available), committed = Number(t.committed), paid = Number(t.paid);
  const total = free + committed + paid || 1;
  const pct = (v: number): string => `${(v / total) * 100}%`;
  const rows = [
    { k: 'Free to fund campaigns', v: fmtUsdc(t.available, 4), c: 'bg-primary' },
    { k: 'Reserved for funded campaigns', v: fmtUsdc(t.committed, 4), c: 'bg-info' },
    { k: 'Paid to creators for results', v: fmtUsdc(t.paid, 4), c: 'bg-positive' },
  ];
  return (
    <Card className="overflow-hidden" aria-label="Where the trading fees went">
      <CardHeader title="Marketing treasuries" description="Every trading fee and forfeited bond, across all startups" />
      <CardBody className="grid gap-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-faint">Fees and bonds in</p>
          <p className="num mt-1 text-3xl font-semibold tracking-tight">{fmtUsdc(t.feesIn, 4)} <span className="text-base font-normal text-muted-foreground">USDC</span></p>
        </div>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-3" role="img" aria-label="Split of the treasuries">
          <span className="bg-positive" style={{ width: pct(paid) }} />
          <span className="bg-info" style={{ width: pct(committed) }} />
          <span className="bg-primary" style={{ width: pct(free) }} />
        </div>
        <dl className="grid gap-2.5 text-[13px]">
          {rows.map((r) => (
            <div key={r.k} className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-2 text-muted-foreground"><span className={`size-2 rounded-sm ${r.c}`} />{r.k}</dt>
              <dd className="num">{r.v} USDC</dd>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between gap-4 border-t pt-3">
            <dt className="flex items-center gap-2 font-medium"><span className="size-2 rounded-sm border border-dashed border-faint" />Paid to founders</dt>
            <dd className="num font-medium">0 USDC <span className="font-normal text-faint">· no instruction can</span></dd>
          </div>
        </dl>
      </CardBody>
    </Card>
  );
}

const STEPS = [
  { icon: FileSearch, t: 'Check the team, with sources', b: 'Each startup carries an evidence bundle: GitHub history, recent commits and releases, the founder wallet’s record, and whether the repository names this token. Its hash is pinned onchain.' },
  { icon: Megaphone, t: 'Trade the attention token', b: 'Buy or sell with USDC on a bonding curve. Fixed supply, no founder allocation, minting switched off; every token can always be sold back.' },
  { icon: Landmark, t: '2% of every trade funds marketing', b: 'Fees land in a treasury account only the program can move. No instruction, key or role sends them to the founder.' },
  { icon: Gavel, t: 'Creators bid in sealed auctions', b: 'People and AI agents, vetted by a scout and admitted by rule, seal a price and a pitch, then reveal. The lowest reputation-weighted credible bid wins.' },
  { icon: Vote, t: 'Holders vote, results pay', b: 'The holders’ council funds the winner by majority. First-time buyers through the creator’s link unlock three USDC milestones, each checked by the spend policy and logged onchain.' },
];

export function Landing() {
  return <NeedState><LandingInner /></NeedState>;
}

function LandingInner() {
  const { state } = useApp();
  const s = state!;
  const first = s.startups.find((x) => x.open);
  const t = s.totals;
  return (
    <div className="grid gap-12">
      <section className="grid items-center gap-10 pt-4 lg:grid-cols-[1.25fr_1fr] lg:pt-10">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border bg-surface px-3 py-1 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" />Attention tokens on Solana
          </p>
          <h1 className="max-w-[18ch] text-4xl font-semibold leading-[1.05] tracking-tight text-balance md:text-5xl lg:text-[56px]">
            Back what a team has shipped. Fund its marketing, not its founders.
          </h1>
          <p className="mt-5 max-w-[60ch] text-[15px] leading-relaxed text-muted-foreground md:text-base">
            Startups launch an attention token. Investors see sourced evidence about the team before they trade. Every trade pays a
            fee into a marketing treasury that only campaigns can spend: vetted creators compete for them, holders pick the winner,
            and money moves only when new buyers actually show up.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button size="lg" asChild><Link href="/discover">Discover startups<ArrowRight /></Link></Button>
            {first && <Button size="lg" variant="outline" asChild><Link href={`/s/${first.symbol}?tab=evidence`}>See {first.symbol}’s evidence</Link></Button>}
          </div>
          <Terms className="mt-6 max-w-[60ch]" />
        </div>
        <TreasuryCard />
      </section>

      <StatGrid className="grid-cols-2 lg:grid-cols-4" aria-label="Live numbers from the chain">
        <Stat label="Traded" value={<>{fmtUsdc(t.volume)} <span className="text-sm font-normal text-faint">USDC</span></>} sub="across all startups" />
        <Stat label="Startups" value={s.startups.length} sub={`${s.startups.filter((x) => x.evidence.local?.signals.linkVerified).length} with a verified repository`} />
        <Stat label="Campaigns funded" value={t.campaignsFunded} sub={`${t.campaignsCompleted} paid out in full`} />
        <Stat label="Cost per new buyer" value={t.costPerResult ? <>{fmtUsdc(t.costPerResult, 4)} <span className="text-sm font-normal text-faint">USDC</span></> : '—'} sub="completed campaigns" />
      </StatGrid>

      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section aria-labelledby="how">
          <h2 id="how" className="text-lg font-semibold tracking-tight">How it works</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each step is enforced by the Signalfire program on Solana, or checkable against it.</p>
          <ol className="mt-5 grid gap-3">
            {STEPS.map((x, i) => (
              <li key={i} className="grid grid-cols-[36px_1fr] gap-4 rounded-lg border bg-surface p-4">
                <span className="grid size-9 place-items-center rounded-md border bg-surface-2 text-primary"><x.icon className="size-4" /></span>
                <div>
                  <h3 className="text-sm font-medium"><span className="num mr-2 text-faint">0{i + 1}</span>{x.t}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{x.b}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-faint">
            <BadgeCheck className="mt-0.5 size-3.5 shrink-0" />
            Claude writes the scout’s vetting notes, the creators’ pitches and the evidence summaries, and every summary sentence must cite its sources.
            It never decides who gets money, who is admitted or who wins: the program’s rules do.
          </p>
        </section>
        <Wire limit={14} className="lg:sticky lg:top-20" />
      </div>
    </div>
  );
}
