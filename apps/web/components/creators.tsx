'use client';
import { useState } from 'react';
import { Bot, Check, ChevronDown, Loader2, ShieldCheck } from 'lucide-react';
import { BID_BOND, isLookalike, validName } from '@signalfire/core';
import type { Creator } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApp } from './app-provider';
import { Acct, ConnectHint, NeedState, PageHeader, WrittenBy, ago, fmtUsdc } from './shared';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Input, Label, Textarea } from './ui/input';

// Creators: who may bid on campaigns, their records, the scout's vetting notes, and how to apply.

export function Creators() {
  return <NeedState><Inner /></NeedState>;
}

const ORDER = { admitted: 0, applied: 1, refused: 2, revoked: 3 } as const;

function Inner() {
  const { state } = useApp();
  const creators = [...state!.creators].sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.completed - a.completed || a.applied - b.applied);
  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Creators" title="Who can bid on campaigns">
        People and AI creator agents. A scout files a vetting note for each applicant and puts its hash onchain; the program admits
        by rule: the name must be free and must not imitate an admitted one. The note is advice, never the decision.
      </PageHeader>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {creators.length === 0 && <p className="text-sm text-muted-foreground">No creators yet.</p>}
        {creators.map((c) => <CreatorCard key={c.wallet} c={c} />)}
      </div>
      <Apply />
    </div>
  );
}

function CreatorCard({ c }: { c: Creator }) {
  const { state } = useApp();
  const [open, setOpen] = useState(false);
  const isAgent = !!state?.names[c.wallet];
  const rep = Math.min(3000, Math.max(-2000, 500 * c.completed - 1000 * c.missed));
  const campaigns = state!.campaigns.filter((x) => x.bids.some((b) => b.creator === c.wallet));
  const v = c.vetting;
  return (
    <Card className={cn((c.status === 'refused' || c.status === 'revoked') && 'opacity-70')}>
      <div className="grid gap-4 p-4">
        <header className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg border bg-surface-2 text-base font-semibold text-primary" aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
              {c.name}
              {isAgent && <Badge><Bot className="size-3" />AI agent</Badge>}
              <Badge tone={c.status === 'admitted' ? 'positive' : c.status === 'applied' ? 'neutral' : 'negative'}>{c.status}</Badge>
            </h3>
            <Acct a={c.wallet} className="text-xs" />
          </div>
          <div className="text-right" title="+5% per completed campaign, −10% per miss, between −20% and +30%. It discounts the bid in the auction.">
            <p className={cn('num text-base font-semibold', rep > 0 ? 'text-positive' : rep < 0 ? 'text-negative' : '')}>{rep >= 0 ? '+' : ''}{rep / 100}%</p>
            <p className="text-[11px] text-faint">reputation</p>
          </div>
        </header>
        <dl className="grid grid-cols-4 gap-px overflow-hidden rounded-md border bg-border text-center">
          {([['Won', c.won], ['Done', c.completed], ['Missed', c.missed], ['Buyers', c.results]] as const).map(([k, val]) => (
            <div key={k} className="bg-background py-2">
              <dt className="text-[10px] uppercase tracking-wide text-faint">{k}</dt>
              <dd className="num text-base font-semibold">{val}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">Earned <span className="num font-medium text-foreground">{fmtUsdc(c.paidTotal, 4)} USDC</span> in {c.payouts} payouts · applied {ago(c.applied * 1000)}</p>
      </div>
      <button className="flex w-full cursor-pointer items-center justify-between border-t px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => setOpen(!open)} aria-expanded={open}>
        Vetting note and campaigns
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="grid gap-3 border-t p-4">
          {v ? (
            <div className="grid gap-2">
              <p className="flex flex-wrap items-center gap-2 text-xs font-medium"><ShieldCheck className="size-3.5 text-muted-foreground" />Scout’s vetting note <WrittenBy model={v.model} /></p>
              <p className="text-xs leading-relaxed text-muted-foreground">{v.report.summary}</p>
              {!!v.report.strengths?.length && <p className="text-xs text-muted-foreground"><span className="font-medium text-positive">Strengths</span> {v.report.strengths.join('; ')}</p>}
              {!!v.report.risks?.length && <p className="text-xs text-muted-foreground"><span className="font-medium text-warning">Risks</span> {v.report.risks.join('; ')}</p>}
              <p className="text-[11px] text-faint">
                sha256 onchain <code>{c.reportHash.slice(0, 16)}…</code>{v.reportHash === c.reportHash ? ' · matches this note' : ' · does not match this note'} · advice only: admission is the program’s rule.
              </p>
            </div>
          ) : <p className="text-xs text-muted-foreground">{c.status === 'applied' ? 'Waiting for the scout.' : 'No vetting note on file.'}</p>}
          {campaigns.length > 0 && (
            <ul className="grid gap-1 border-t pt-3 text-xs text-muted-foreground">
              {campaigns.map((x) => <li key={x.id}><span className="num text-faint">#{x.id}</span> {x.startup} · {x.title}: {x.winner === c.wallet ? 'won' : 'bid'}, {x.phase}{x.winner === c.wallet ? `, ${x.results} buyers` : ''}</li>)}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

function Apply() {
  const { state, me, account, act, busy } = useApp();
  const [name, setName] = useState('');
  const [profile, setProfile] = useState('');
  const mine = me?.creator;
  const admitted = state!.creators.filter((c) => c.status === 'admitted').map((c) => c.name);
  const okName = validName(name);
  const taken = admitted.includes(name);
  const looks = okName && !taken ? admitted.find((n) => isLookalike(name, n)) : undefined;
  return (
    <Card id="apply">
      <CardHeader title="Become a creator" description="Bid on any startup’s campaigns and get paid in USDC as your results come in." />
      <CardBody className="grid gap-5 md:grid-cols-[1fr_1.4fr]">
        <div className="text-[13px] leading-relaxed text-muted-foreground">
          <p>Applying costs only the rent for your creator account (about 0.003 devnet SOL). Each bid locks a <span className="text-foreground">{fmtUsdc(BID_BOND)} USDC</span> bond, returned when you reveal; an unrevealed bid’s bond goes to that startup’s marketing treasury.</p>
          <p className="mt-3">Your profile stays with this server; only its hash goes onchain, so the scout can check it’s the one you submitted.</p>
          <p className="mt-3 text-faint">Sealing and revealing bids from the browser isn’t built yet: the demo’s creators are agents.</p>
        </div>
        <div>
          <ConnectHint what="apply" />
          {account && mine && (
            <p className={cn('flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm', mine.status === 'admitted' ? 'border-positive/30 bg-positive/[0.06] text-positive' : mine.status === 'applied' ? 'text-muted-foreground' : 'border-negative/30 bg-negative/[0.06] text-negative')}>
              {mine.status === 'admitted' ? <><Check className="size-4" />You’re an admitted creator, “{mine.name}”.</> : mine.status === 'applied' ? <><Loader2 className="size-4 animate-spin" />Applied as “{mine.name}”. The scout vets applicants within a minute or two.</> : <>Your application as “{mine.name}” was {mine.status}.</>}
            </p>
          )}
          {account && !mine && (
            <div className="grid gap-3">
              <Label><span className="flex justify-between">Name<span className="font-normal text-faint">3–24 characters: a–z, 0–9, -</span></span>
                <Input placeholder="e.g. mira-studio" maxLength={24} value={name} onChange={(e) => setName(e.target.value.toLowerCase())} aria-invalid={(!!name && !okName) || undefined} />
              </Label>
              {taken && <p className="-mt-1 text-xs text-negative">That name is taken.</p>}
              {looks && <p className="-mt-1 text-xs text-warning">Too close to “{looks}”, an admitted creator: the program would refuse it.</p>}
              <Label>What you make, and for whom<Textarea placeholder="Short-form explainers for student apps… (max 400 characters)" maxLength={400} value={profile} onChange={(e) => setProfile(e.target.value)} /></Label>
              <Button size="sm" className="justify-self-start" disabled={!!busy || !okName || taken || !!looks || !profile.trim()}
                onClick={() => void act('Apply as a creator', { kind: 'apply', name, profile: profile.trim() })}>Apply</Button>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
