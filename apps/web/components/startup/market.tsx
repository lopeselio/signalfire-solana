'use client';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Link2 } from 'lucide-react';
import { FEE_BPS, MIN_ATTRIB, SUPPLY, minOut, parseUnits, quoteBuy, quoteSell } from '@signalfire/core';
import { acctUrl, type Startup, type Trade } from '@/lib/api';
import { useApp } from '../app-provider';
import { PriceChart } from '../price-chart';
import { Acct, ConnectHint, Empty, Facts, Terms, Usdc, ago, fmtPrice, fmtTokens, fmtUsdc, useNow } from '../shared';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { Input, NativeSelect } from '../ui/input';
import { Table, Td, Th, Tr } from '../ui/table';
import { Segmented } from '../ui/tabs';
import { Wire } from '../wire';

export function Market({ s, trades }: { s: Startup; trades: Trade[] | null }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid min-w-0 gap-6">
        <Card>
          <CardHeader title="Price" description="The curve price after each onchain trade, in USDC per token"
            action={<span className="flex gap-3 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-positive" />buy</span><span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-negative" />sell</span></span>} />
          <CardBody className="pb-2">
            {trades === null ? <div className="h-64 animate-pulse rounded-md bg-surface-2" /> : <PriceChart trades={trades} circulating={s.circulating} sym={s.symbol} />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent trades" description="From the program's trade ring (the last 120). Buys tagged with a campaign count toward that creator’s results." />
          <TradeList trades={trades ?? []} sym={s.symbol} />
        </Card>
        <Wire limit={8} startup={s.symbol} />
      </div>
      <div className="grid gap-6">
        <TradePanel s={s} />
        <SupplyPanel s={s} />
      </div>
    </div>
  );
}

function TradeList({ trades, sym }: { trades: Trade[]; sym: string }) {
  const now = useNow(10000);
  if (!trades.length) return <Empty>No trades yet. The first buy sets the price moving.</Empty>;
  return (
    <Table>
      <thead><tr><Th>Side</Th><Th>Wallet</Th><Th className="text-right">{sym}</Th><Th className="text-right">USDC</Th><Th className="text-right">Fee to treasury</Th><Th className="text-right">Time</Th></tr></thead>
      <tbody>
        {[...trades].reverse().slice(0, 12).map((t, i) => (
          <Tr key={`${t.ts}-${i}`}>
            <Td>
              <span className="flex items-center gap-1.5">
                <span className={t.kind === 'buy' ? 'font-medium text-positive' : 'font-medium text-negative'}>{t.kind === 'buy' ? 'Buy' : 'Sell'}</span>
                {t.campaign !== null && <Badge tone="primary">campaign #{t.campaign}</Badge>}
              </span>
            </Td>
            <Td><Acct a={t.trader} /></Td>
            <Td className="text-right">{fmtTokens(t.tokens)}</Td>
            <Td className="text-right">{fmtUsdc(t.usdc, 4)}</Td>
            <Td className="text-right text-muted-foreground">{fmtUsdc(t.fee, 4)}</Td>
            <Td className="text-right text-faint">{ago(t.ts * 1000, now)}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

function TradePanel({ s }: { s: Startup }) {
  const { state, me, account, act, busy } = useApp();
  const params = useSearchParams();
  const m = /^c(\d{1,6})$/.exec(params.get('ref') ?? '');
  const ref = m ? Number(m[1]) : null;
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useState('1');
  const [slip, setSlip] = useState(100);
  const refCampaign = ref !== null ? state!.campaigns.find((c) => c.id === ref && c.startup === s.symbol) : undefined;
  const sym = s.symbol;
  const bal = BigInt(me?.tokens.find((t) => t.symbol === s.symbol)?.balance ?? '0');
  const usdcBal = BigInt(me?.usdc ?? '0');
  const x0 = BigInt(s.circulating);
  const quote = useMemo(() => {
    try {
      if (side === 'buy') {
        const g = parseUnits(amount);
        if (g <= 0n) return null;
        const q = quoteBuy(x0, g);
        return { kind: 'buy' as const, q, g, min: minOut(q.tokens, BigInt(slip)), after: x0 + q.tokens };
      }
      const t = parseUnits(amount);
      if (t <= 0n || t > x0) return null;
      const q = quoteSell(x0, t);
      return { kind: 'sell' as const, q, t, min: minOut(q.out, BigInt(slip)), after: x0 - t };
    } catch { return null; }
  }, [side, amount, slip, x0]);
  const over = quote?.kind === 'sell' ? quote.t > bal : quote?.kind === 'buy' ? !!me && quote.g > usdcBal : false;

  const submit = (): void => {
    if (!quote) return;
    if (quote.kind === 'buy') void act(`Buy ${sym}`, { kind: 'buy', symbol: sym, usdc: quote.g.toString(), slippageBps: slip, campaign: ref });
    else void act(`Sell ${sym}`, { kind: 'sell', symbol: sym, tokens: quote.t.toString(), slippageBps: slip });
  };

  return (
    <Card aria-label="Trade">
      <CardHeader title={`Trade ${sym}`} description="Quotes use the program’s own curve math; the server re-quotes and simulates before you sign" />
      <CardBody className="grid gap-4">
        {!s.open && <p className="rounded-md bg-surface-2 px-3 py-2 text-xs text-muted-foreground">The founder hasn’t opened this market yet.</p>}
        <Segmented value={side} onChange={(v) => { setSide(v); setAmount(v === 'buy' ? '1' : bal > 0n ? fmtTokens(bal, 6).replace(/,/g, '') : '100'); }}
          options={[{ value: 'buy', label: 'Buy', tone: 'positive' }, { value: 'sell', label: 'Sell', tone: 'negative' }]} />
        {ref !== null && side === 'buy' && (
          <p className="flex gap-2 rounded-md border border-primary/25 bg-primary/[0.07] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <Link2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>You’re buying through campaign #{ref}’s link{refCampaign ? ` (“${refCampaign.title}”)` : ''}. Your first buy of at least {fmtUsdc(MIN_ATTRIB)} USDC counts toward that creator’s results{refCampaign && refCampaign.phase !== 'running' ? ', but this campaign isn’t running right now' : ''}.</span>
          </p>
        )}
        <div className="grid gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{side === 'buy' ? 'You pay' : 'You sell'}</span>
            {account && (side === 'buy'
              ? <span>Balance <span className="num">{fmtUsdc(usdcBal)}</span> USDC</span>
              : <button className="cursor-pointer hover:text-foreground" onClick={() => setAmount(fmtTokens(bal, 6).replace(/,/g, ''))}>Balance <span className="num">{fmtTokens(bal)}</span> {sym}</button>)}
          </div>
          <div className="relative">
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={side === 'buy' ? 'Amount in USDC' : `Amount in ${sym}`} aria-invalid={over || undefined}
              className="num h-12 pr-20 text-lg font-medium" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{side === 'buy' ? 'USDC' : sym}</span>
          </div>
          {side === 'buy' && (
            <div className="grid grid-cols-4 gap-1.5">
              {['1', '2', '5', '10'].map((p) => <Button key={p} variant="outline" size="xs" onClick={() => setAmount(p)} className={amount === p ? 'border-primary/50 text-foreground' : ''}>{p}</Button>)}
            </div>
          )}
        </div>
        <div className="rounded-md border bg-background px-3 py-1" aria-live="polite">
          {!quote && <p className="py-2 text-[13px] text-muted-foreground">Enter an amount.</p>}
          {quote?.kind === 'buy' && (
            <Facts rows={[
              { k: 'You receive about', v: <span className="font-medium text-foreground">{fmtTokens(quote.q.tokens)} {sym}</span> },
              { k: 'Fee to marketing treasury', v: `${fmtUsdc(quote.q.fee, 4)} USDC` },
              { k: 'Price after', v: `${fmtPrice(((100_000_000_000_000n + 10_000n * quote.after) * 1_000_000n) / 10n ** 18n)} USDC` },
              { k: 'Minimum accepted', v: `${fmtTokens(quote.min)} ${sym}` },
            ]} />
          )}
          {quote?.kind === 'sell' && (
            <Facts rows={[
              { k: 'You receive about', v: <span className="font-medium text-foreground">{fmtUsdc(quote.q.out, 4)} USDC</span> },
              { k: 'Fee to marketing treasury', v: `${fmtUsdc(quote.q.fee, 4)} USDC` },
              { k: 'Minimum accepted', v: `${fmtUsdc(quote.min, 4)} USDC` },
            ]} />
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Slippage limit</span>
          <NativeSelect value={slip} onChange={(e) => setSlip(Number(e.target.value))} aria-label="Slippage limit">
            <option value={50}>0.5%</option><option value={100}>1%</option><option value={300}>3%</option>
          </NativeSelect>
        </div>
        {account ? (
          <>
            {over && <p className="text-xs text-negative">{side === 'buy' ? <>You hold {fmtUsdc(usdcBal)} devnet USDC. Get more at <a className="underline" href="https://faucet.circle.com" target="_blank" rel="noreferrer">faucet.circle.com</a>.</> : `You hold ${fmtTokens(bal)} ${sym}.`}</p>}
            <Button size="lg" variant={side === 'buy' ? 'positive' : 'negative'} className="w-full" disabled={!quote || !!busy || over || !s.open} onClick={submit}>
              {busy ? 'Waiting…' : side === 'buy' ? `Buy ${sym}` : `Sell ${sym}`}
            </Button>
          </>
        ) : <ConnectHint what={`buy or sell ${sym}`} />}
        <Terms compact />
      </CardBody>
    </Card>
  );
}

function SupplyPanel({ s }: { s: Startup }) {
  const circ = BigInt(s.circulating);
  const pct = Number((circ * 10000n) / SUPPLY) / 100;
  return (
    <Card>
      <CardHeader title="Supply and fees" description="Fixed supply, no founder allocation, minting switched off" />
      <CardBody className="grid gap-3">
        <div>
          <div className="mb-1.5 flex justify-between text-xs text-muted-foreground"><span>Circulating</span><span className="num">{pct}%</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-label={`${pct}% of the supply is circulating`}>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(pct, 0.8)}%` }} />
          </div>
        </div>
        <Facts rows={[
          { k: 'Total supply, fixed', v: `1,000,000 ${s.symbol}` },
          { k: 'Circulating', v: `${fmtTokens(circ)} ${s.symbol}` },
          { k: 'On the curve, unsold', v: `${fmtTokens(SUPPLY - circ)} ${s.symbol}` },
          { k: 'Founder allocation', v: `0 ${s.symbol}`, strong: true },
          { k: 'Curve reserve', v: <Usdc v={s.reserve} /> },
          { k: 'Trading fee', v: `${Number(FEE_BPS) / 100}% → marketing treasury only` },
          { k: 'Fees in so far', v: <Usdc v={s.feesIn} d={4} /> },
          { k: 'Volume', v: <Usdc v={s.volume} /> },
        ]} />
        <p className="text-xs leading-relaxed text-faint">
          Price per token = 0.0001 USDC + 0.01 USDC × (circulating ÷ 1,000,000). The reserve always covers the area under that line,
          so every token can be sold back. The mint is Token-2022 with its metadata onchain; its mint authority was removed when the market opened.{' '}
          <a className="text-muted-foreground hover:text-foreground" href={acctUrl(s.mint)} target="_blank" rel="noreferrer">Mint</a> ·{' '}
          <a className="text-muted-foreground hover:text-foreground" href={acctUrl(s.vaults.reserve)} target="_blank" rel="noreferrer">Reserve vault</a> ·{' '}
          <a className="text-muted-foreground hover:text-foreground" href={acctUrl(s.vaults.treasury)} target="_blank" rel="noreferrer">Treasury vault</a>
        </p>
      </CardBody>
    </Card>
  );
}
