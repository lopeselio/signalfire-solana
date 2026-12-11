'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Check, Coins, FileSearch, Landmark, Vote } from 'lucide-react';
import { validSymbol } from '@signalfire/core';
import { useApp } from './app-provider';
import { ConnectHint, NeedState, PageHeader, Terms } from './shared';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Input, Label, Textarea } from './ui/input';

// Launch a startup in two signatures: create the token (Token-2022 mint with metadata), then open the market (the whole
// supply onto the curve, minting switched off).

export function Launch() {
  return <NeedState><Inner /></NeedState>;
}

function Inner() {
  const { state, account, act, busy } = useApp();
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [pitch, setPitch] = useState('');
  const [github, setGithub] = useState('');
  const [repo, setRepo] = useState('');
  const mineUnopened = state!.startups.filter((s) => s.founder === account && !s.open);
  const taken = state!.startups.some((s) => s.symbol === symbol);
  const okSym = validSymbol(symbol) && !taken;
  const okRepo = !repo || /^[\w.-]+\/[\w.-]+$/.test(repo);
  const creates = [
    { icon: Coins, t: 'Attention token', b: 'A Token-2022 mint named “… (not equity)”, 1,000,000 fixed supply, all on the bonding curve. You get none, and minting is switched off when the market opens.' },
    { icon: Landmark, t: 'Marketing treasury', b: '2% of every trade, in USDC, in an account only the program moves. Only campaigns can spend it, milestone by milestone.' },
    { icon: Vote, t: 'Holders’ council', b: 'Starts with you. Anyone holding 100 tokens can join; a majority funds each campaign.' },
    { icon: FileSearch, t: 'Evidence', b: 'Your GitHub login and repository, checked by the evidence collector. Add signalfire.json naming your mint to the repository to make the link verified.' },
  ];
  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Launch" title="Launch a startup">
        Two signatures create your attention token and open its market. You become the founder: you post campaign briefs and set the
        constraints the rules run within. You can’t withdraw from the treasury.
      </PageHeader>
      {mineUnopened.map((s) => (
        <Card key={s.symbol} className="border-primary/40">
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">Your token <span className="font-mono font-medium">{s.symbol}</span> exists but its market isn’t open yet.</p>
            <Button disabled={!!busy} onClick={() => void act(`Open ${s.symbol}`, { kind: 'open', symbol: s.symbol })}>Open the market</Button>
          </CardBody>
        </Card>
      ))}
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Details" description="You pay the rent for the new accounts, about 0.03 devnet SOL" />
          <CardBody className="grid gap-4">
            <ConnectHint what="launch a startup" />
            <Label><span className="flex justify-between">Symbol<span className="font-normal text-faint">2–8 characters: A–Z, 0–9</span></span>
              <Input value={symbol} placeholder="e.g. LUMEN" className="font-mono" disabled={!account}
                onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} aria-invalid={(!!symbol && !okSym) || undefined} />
            </Label>
            {taken && <p className="-mt-2 text-xs text-negative">That symbol is taken.</p>}
            <Label>Name<Input maxLength={32} value={name} placeholder="e.g. Lumen Labs" disabled={!account} onChange={(e) => setName(e.target.value)} /></Label>
            <Label><span className="flex justify-between">Pitch<span className="font-normal text-faint">max 200 characters</span></span>
              <Textarea maxLength={200} value={pitch} disabled={!account} placeholder="What it is and who it’s for." onChange={(e) => setPitch(e.target.value)} />
            </Label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Label>Your GitHub login<Input maxLength={39} value={github} placeholder="e.g. octocat" disabled={!account} onChange={(e) => setGithub(e.target.value.trim())} /></Label>
              <Label>Repository<Input maxLength={100} value={repo} placeholder="owner/name" disabled={!account} onChange={(e) => setRepo(e.target.value.trim())} aria-invalid={!okRepo || undefined} /></Label>
            </div>
            <Button size="lg" disabled={!account || !okSym || !name.trim() || !okRepo || !!busy} onClick={() => void (async () => {
              const sig = await act(`Launch ${symbol}`, { kind: 'launch', symbol, name: name.trim(), pitch: pitch.trim(), github, repo });
              if (sig) await act(`Open ${symbol}`, { kind: 'open', symbol });
            })()}>
              Launch {symbol || 'it'}
            </Button>
            <Terms />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="What you get" />
          <CardBody>
            <ul className="grid gap-4">
              {creates.map((x) => (
                <li key={x.t} className="grid grid-cols-[32px_1fr] gap-3">
                  <span className="grid size-8 place-items-center rounded-md border bg-surface-2 text-primary"><x.icon className="size-4" /></span>
                  <div>
                    <p className="text-sm font-medium">{x.t}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{x.b}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ul className="mt-5 grid gap-1.5 border-t pt-4 text-xs text-muted-foreground">
              {['Founder allocation: 0 tokens', 'Fees go only to the marketing treasury', 'You set caps; the program enforces hard limits'].map((x) => (
                <li key={x} className="flex items-center gap-2"><Check className="size-3.5 text-positive" />{x}</li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-faint">See how others look to investors on <Link className="underline" href="/discover">Discover</Link>.</p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
