'use client';
import { useState } from 'react';
import { Check, ChevronDown, Copy, Lock, Trophy, Users } from 'lucide-react';
import { BID_BOND, MILESTONES, threshold } from '@signalfire/core';
import { acctUrl, type AuditEntry, type Campaign, type Startup } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApp } from '../app-provider';
import { Acct, ConnectHint, Empty, Facts, Usdc, WrittenBy, ago, flagTone, fmtLeft, fmtTokens, fmtUsdc, useNow } from '../shared';
import { Badge, type Tone } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { Table, Td, Th, Tr } from '../ui/table';

export function Treasury({ s, campaigns }: { s: Startup; campaigns: Campaign[] | null }) {
  const { me, account, act, busy } = useApp();
  const list = [...(campaigns ?? [])].sort((a, b) => b.id - a.id);
  const bal = BigInt(me?.tokens.find((t) => t.symbol === s.symbol)?.balance ?? '0');
  const isHolder = !!account && s.council.some((m) => m.key === account);
  const min = BigInt(s.constraints.minHolderTokens);
  const c = s.constraints;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="order-2 grid gap-6 lg:order-none">
        <Card>
          <CardHeader title="Marketing treasury" description={<>A USDC account only the program can move: <a className="hover:text-foreground" href={acctUrl(s.vaults.treasury)} target="_blank" rel="noreferrer">vault</a></>} />
          <CardBody className="py-2">
            <Facts rows={[
              { k: 'Free to fund campaigns', v: <Usdc v={s.available} d={4} /> },
              { k: 'Reserved for funded campaigns', v: <Usdc v={s.committed} d={4} /> },
              { k: 'Paid to creators', v: <Usdc v={s.paid} d={4} /> },
              { k: 'Trading fees in', v: <Usdc v={s.feesIn} d={4} /> },
              { k: 'Forfeited bid bonds in', v: <Usdc v={s.forfeited} d={4} /> },
              { k: 'Paid to the founder', v: <span className="text-positive">0 USDC, no instruction can</span>, strong: true },
            ]} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Founder’s constraints" description="The founder’s only lever, inside the program’s hard limits" />
          <CardBody className="py-2">
            <Facts rows={[
              { k: 'Largest campaign budget', v: <Usdc v={c.campaignCap} /> },
              { k: 'Largest single payout', v: <Usdc v={c.maxPayout} /> },
              { k: 'Payouts per hour', v: c.payoutsPerHour },
              { k: 'Credible bid floor', v: `${c.minBidBps / 100}% of budget` },
              { k: 'To join the holders', v: `${fmtTokens(c.minHolderTokens, 0)} ${s.symbol}` },
            ]} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Users className="size-4 text-muted-foreground" />Holders’ council</span>}
            description="One holder, one vote, inside the program. A majority funds a campaign; members who sell below the minimum can be removed by anyone." />
          <CardBody className="grid gap-3">
            <ul className="grid gap-1.5 text-[13px]">
              {s.council.map((m) => <li key={m.key} className="flex items-center justify-between gap-2"><Acct a={m.key} /><span className="text-[11px] text-faint">joined {ago(m.joined * 1000)}</span></li>)}
            </ul>
            {account && !isHolder && (bal >= min
              ? <Button className="w-full" disabled={!!busy} onClick={() => void act(`Join ${s.symbol} holders`, { kind: 'join', symbol: s.symbol })}>Join the holders</Button>
              : <p className="rounded-md bg-surface-2 px-3 py-2 text-xs text-muted-foreground">Hold at least {fmtTokens(min, 0)} {s.symbol} to join. You hold {fmtTokens(bal)}.</p>)}
            {isHolder && <p className="flex items-center gap-2 text-xs text-positive"><Check className="size-3.5" />You’re on the council: you can vote on campaigns proposed after you joined.</p>}
            <ConnectHint what="join the holders and vote" />
          </CardBody>
        </Card>
      </div>
      <div className="grid min-w-0 gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold tracking-tight">Campaigns</h2>
          <span className="text-xs text-muted-foreground">{list.length} total</span>
        </div>
        {campaigns === null && <Card><Empty>Loading…</Empty></Card>}
        {campaigns && list.length === 0 && <Card><Empty>No campaigns yet. When the treasury has fees in it, the founder posts a brief and creators start bidding.</Empty></Card>}
        {list.map((cm) => <CampaignCard key={cm.id} c={cm} s={s} isHolder={isHolder} />)}
      </div>
    </div>
  );
}

const STEPS = ['Sealed bids', 'Reveal', 'Holders vote', 'Running', 'Paid'];
function stepIndex(c: Campaign, now: number): number {
  if (c.phase === 'bidding') return now < c.commitEnd ? 0 : 1;
  if (c.phase === 'voting') return 2;
  if (c.phase === 'running') return 3;
  if (c.phase === 'completed') return 4;
  return -1;
}
const BADGE: Record<string, { label: string; tone: Tone }> = {
  bidding: { label: 'Bidding', tone: 'primary' }, voting: { label: 'Holders voting', tone: 'info' }, running: { label: 'Running', tone: 'primary' },
  completed: { label: 'Paid out', tone: 'positive' }, expired: { label: 'Expired', tone: 'negative' }, rejected: { label: 'Rejected by holders', tone: 'negative' },
  noWinner: { label: 'No credible bids', tone: 'negative' },
};
const ENDED: Record<string, string> = {
  expired: 'Expired: the unpaid part went back to the treasury, and the creator’s record shows a miss.',
  rejected: 'The holders voted it down. The budget stays in the treasury.',
  noWinner: 'No credible bid was revealed. Unrevealed bonds went to the treasury.',
};

function CampaignCard({ c, s, isHolder }: { c: Campaign; s: Startup; isHolder: boolean }) {
  const { account, act, busy } = useApp();
  const nowMs = useNow(1000);
  const now = nowMs / 1000;
  const [open, setOpen] = useState(['bidding', 'voting', 'running'].includes(c.phase));
  const [copied, setCopied] = useState(false);
  const idx = stepIndex(c, now);
  const refLink = typeof window === 'undefined' ? '' : `${location.origin}/s/${s.symbol}?ref=c${c.id}`;
  let clock = '';
  if (c.phase === 'bidding') clock = now < c.commitEnd ? `Bids close in ${fmtLeft((c.commitEnd - now) * 1000)}` : now < c.revealEnd ? `Reveals close in ${fmtLeft((c.revealEnd - now) * 1000)}` : 'Waiting for anyone to settle';
  else if (c.phase === 'running') clock = `Ends in ${fmtLeft((c.deadline - now) * 1000)}`;
  else if (c.phase === 'voting') clock = `${c.yes} yes · ${c.no} no of ${c.councilSize}; a majority decides`;
  const member = account ? s.council.find((m) => m.key === account) : undefined;
  const canVote = c.phase === 'voting' && !!member && member.joined < c.proposed && !c.voters.includes(account!);
  const badge = BADGE[c.phase] ?? { label: c.phase, tone: 'neutral' as Tone };
  return (
    <Card className={cn(['running', 'bidding', 'voting'].includes(c.phase) && 'border-border-strong')}>
      <button className="flex w-full cursor-pointer items-start justify-between gap-4 px-4 py-3.5 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-xs text-faint">#{c.id}</span>
            <h3 className="text-sm font-medium">{c.title}</h3>
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Budget <Usdc v={c.budget} /> for {c.target} new {s.symbol} buyers
            {clock && <> · <span className="font-medium text-primary">{clock}</span></>}
          </p>
        </div>
        <ChevronDown className={cn('mt-1 size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      <div className="px-4 pb-3.5">
        {idx >= 0 ? (
          <ol className="grid grid-cols-5 gap-1.5" aria-label="Campaign phase">
            {STEPS.map((p, i) => (
              <li key={p} className="grid gap-1.5">
                <span className={cn('h-1 rounded-full', i < idx ? 'bg-primary/45' : i === idx ? 'bg-primary' : 'bg-surface-3')} />
                <span className={cn('text-[11px]', i === idx ? 'font-medium text-foreground' : i < idx ? 'text-muted-foreground' : 'text-faint')}>{p}</span>
              </li>
            ))}
          </ol>
        ) : <p className="text-xs text-negative">{ENDED[c.phase] ?? c.phase}</p>}
      </div>
      {open && (
        <div className="grid gap-5 border-t px-4 py-4">
          <p className="text-[13px] leading-relaxed text-muted-foreground">{c.brief}</p>

          <section>
            <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">Bid book</h4>
            {c.bids.length === 0 && <p className="text-xs text-muted-foreground">No bids yet. Admitted creators seal a price and a pitch with a {fmtUsdc(BID_BOND)} USDC bond, returned when they reveal.</p>}
            <ul className="grid gap-2">
              {c.bids.map((b) => {
                const p = c.pitches[b.creator];
                const win = c.winner === b.creator;
                return (
                  <li key={b.creator} className={cn('rounded-md border px-3 py-2.5', win ? 'border-primary/40 bg-primary/[0.05]' : 'bg-background')}>
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <Acct a={b.creator} />
                      {win && <Badge tone="primary"><Trophy className="size-3" />winner</Badge>}
                      {b.revealed ? (
                        <>
                          <span className="num ml-auto font-medium">{fmtUsdc(b.price, 4)} USDC</span>
                          <Badge tone={b.credible ? 'positive' : 'negative'}>{b.credible ? 'credible' : 'outside range'}</Badge>
                        </>
                      ) : (
                        <span className="ml-auto flex items-center gap-1.5 font-mono text-[11px] text-faint" title={b.hash}><Lock className="size-3" />sealed {b.hash.slice(0, 14)}…</span>
                      )}
                    </div>
                    {p && <p className="mt-2 border-l-2 border-border-strong pl-3 text-[13px] leading-relaxed text-muted-foreground">{p.pitch} <WrittenBy model={p.model} /></p>}
                  </li>
                );
              })}
            </ul>
          </section>

          {c.winner && c.phase !== 'bidding' && (
            <section>
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">Holders’ vote</h4>
              <div className="rounded-md border bg-background p-3 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-muted-foreground">Fund <Acct a={c.winner} /> at <Usdc v={c.price} d={4} />, reserving it from the treasury</p>
                  <span className="num text-xs"><span className="text-positive">{c.yes} yes</span> · <span className="text-negative">{c.no} no</span> · {c.councilSize} voters</span>
                </div>
                {c.voters.length > 0 && <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t pt-2 text-xs">{c.voters.map((v) => <Acct key={v} a={v} />)}</p>}
                {canVote && (
                  <div className="mt-3 flex gap-2 border-t pt-3">
                    <Button size="sm" variant="positive" disabled={!!busy} onClick={() => void act('Vote yes', { kind: 'vote', campaign: c.id, approve: true })}>Vote yes</Button>
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void act('Vote no', { kind: 'vote', campaign: c.id, approve: false })}>Vote no</Button>
                  </div>
                )}
                {c.phase === 'voting' && !isHolder && account && <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Only council members who joined before this proposal can vote.</p>}
              </div>
            </section>
          )}

          {['running', 'completed', 'expired'].includes(c.phase) && (
            <section>
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">Results and milestones</h4>
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: MILESTONES }, (_, k) => {
                  const need = threshold(c.target, k + 1);
                  const paid = c.milestonesPaid > k;
                  const ready = !paid && c.results >= need;
                  return (
                    <div key={k} className={cn('grid gap-0.5 rounded-md border px-3 py-2 text-xs', paid ? 'border-positive/35 bg-positive/[0.06]' : ready ? 'border-primary/40' : 'bg-background')}>
                      <span className="font-medium">Milestone {k + 1}</span>
                      <span className="num text-muted-foreground">{Math.min(c.results, need)}/{need} buyers</span>
                      <span className={paid ? 'text-positive' : ready ? 'text-primary' : 'text-faint'}>{paid ? 'Paid' : ready ? 'Unlocked' : 'Waiting'}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {c.results} of {c.target} first-time buyers came through the link. Paid so far <Usdc v={c.paid} d={4} />{c.results > 0 && BigInt(c.paid) > 0n && <>, {fmtUsdc(BigInt(c.paid) / BigInt(c.results), 4)} USDC per buyer</>}.
              </p>
              {c.phase === 'running' && (
                <div className="mt-3 flex items-center gap-2 rounded-md border bg-background py-1.5 pl-3 pr-1.5">
                  <span className="text-xs text-faint">Referral link</span>
                  <code className="min-w-0 flex-1 truncate text-xs">{refLink}</code>
                  <Button size="xs" variant="outline" onClick={() => { void navigator.clipboard?.writeText(refLink); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                    {copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              )}
            </section>
          )}
          <p className="border-t pt-3 text-xs text-muted-foreground">Campaign account <Acct a={c.address} /> · every field above is read from it.</p>
        </div>
      )}
    </Card>
  );
}

export function AuditLog({ s, rows }: { s: Startup; rows: AuditEntry[] | null }) {
  const now = useNow(10000);
  return (
    <Card>
      <CardHeader title="Audit log" description={`Every payout attempt for ${s.symbol}, and the spend policy's decision, written onchain by the program as its own account. Held payouts move nothing.`} />
      {rows === null && <Empty>Loading…</Empty>}
      {rows && rows.length === 0 && <Empty>Nothing logged yet.</Empty>}
      {rows && rows.length > 0 && (
        <Table>
          <thead><tr><Th>#</Th><Th>Action</Th><Th>Payee</Th><Th className="text-right">Amount (USDC)</Th><Th>Outcome and flags</Th><Th className="text-right">Time</Th></tr></thead>
          <tbody>
            {rows.slice(0, 60).map((e) => (
              <Tr key={e.index}>
                <Td className="text-faint"><a className="hover:text-foreground" href={acctUrl(e.address)} target="_blank" rel="noreferrer">{e.index}</a></Td>
                <Td className="whitespace-nowrap">{e.kind === 'payout' ? `milestone ${e.milestone}` : 'admission'}{e.campaign !== null && <span className="text-faint"> #{e.campaign}</span>}</Td>
                <Td><Acct a={e.payee} /></Td>
                <Td className="text-right">{e.amount !== '0' ? fmtUsdc(e.amount, 4) : '—'}</Td>
                <Td><span className="flex flex-wrap gap-1"><Badge tone={flagTone(e.outcomeName)}>{e.outcomeName}</Badge>{e.flagNames.map((f) => <Badge key={f} tone={flagTone(f)}>{f}</Badge>)}</span></Td>
                <Td className="whitespace-nowrap text-right text-faint">{ago(e.ts * 1000, now)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
