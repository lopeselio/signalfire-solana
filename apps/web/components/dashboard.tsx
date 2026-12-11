'use client';
import { useRouter } from 'next/navigation';
import { useApp } from './app-provider';
import { Acct, Empty, NeedState, PageHeader, Stat, StatGrid, fmtPrice, fmtTokens, fmtUsdc } from './shared';
import { Badge } from './ui/badge';
import { Card, CardHeader } from './ui/card';
import { Table, Td, Th, Tr } from './ui/table';

// Public data, read live from the chain through /api/state, and the written thesis.

export function Dashboard() {
  return <NeedState><Inner /></NeedState>;
}

const unit = <span className="text-sm font-normal text-faint">USDC</span>;

function Inner() {
  const { state } = useApp();
  const router = useRouter();
  const s = state!;
  const t = s.totals;
  const done = s.campaigns.filter((c) => c.phase === 'completed' || c.phase === 'expired');
  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Dashboard" title="Read live from the chain">
        Every number here comes from the Signalfire program’s accounts on Solana devnet, refreshed every few seconds.
      </PageHeader>

      <StatGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6" aria-label="Totals">
        <Stat label="Traded" value={<>{fmtUsdc(t.volume)} {unit}</>} />
        <Stat label="Fees and bonds in" value={<>{fmtUsdc(t.feesIn, 4)} {unit}</>} />
        <Stat label="Paid to creators" value={<>{fmtUsdc(t.paid, 4)} {unit}</>} />
        <Stat label="Paid out / funded" value={`${t.campaignsCompleted}/${t.campaignsFunded}`} sub="campaigns" />
        <Stat label="New buyers" value={t.results} sub="from completed campaigns" />
        <Stat label="Cost per buyer" value={t.costPerResult ? <>{fmtUsdc(t.costPerResult, 4)} {unit}</> : '—'} />
      </StatGrid>

      <Card>
        <CardHeader title="Startups" description="Click a row to open its market" />
        <Table>
          <thead><tr><Th>Startup</Th><Th className="text-right">Price</Th><Th className="text-right">Circulating</Th><Th className="text-right">Fees in</Th><Th className="text-right">Treasury free</Th><Th className="text-right">Paid out</Th><Th className="text-right">Campaigns</Th><Th className="text-right">Buyers</Th><Th className="text-right">Council</Th></tr></thead>
          <tbody>
            {s.startups.map((st) => (
              <Tr key={st.symbol} className="cursor-pointer" onClick={() => router.push(`/s/${st.symbol}`)}>
                <Td><span className="flex items-center gap-2"><Badge tone="primary" className="font-mono">{st.symbol}</Badge><span className="font-medium">{st.name}</span>{!st.open && <Badge tone="warning">not open</Badge>}</span></Td>
                <Td className="text-right">{fmtPrice(st.price)}</Td>
                <Td className="text-right">{fmtTokens(st.circulating, 0)}</Td>
                <Td className="text-right">{fmtUsdc(st.feesIn, 4)}</Td>
                <Td className="text-right">{fmtUsdc(st.available, 4)}</Td>
                <Td className="text-right">{fmtUsdc(st.paid, 4)}</Td>
                <Td className="text-right">{s.campaigns.filter((c) => c.startup === st.symbol).length}</Td>
                <Td className="text-right">{st.buyers}</Td>
                <Td className="text-right">{st.council.length}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        <p className="border-t px-4 py-2 text-[11px] text-faint">Amounts in devnet USDC.</p>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Cost per result" description="Completed and expired campaigns" />
          {done.length === 0 ? <Empty>No campaign has finished yet.</Empty> : (
            <Table>
              <thead><tr><Th>Campaign</Th><Th>Creator</Th><Th className="text-right">Spend</Th><Th className="text-right">Buyers</Th><Th className="text-right">Per buyer</Th></tr></thead>
              <tbody>
                {[...done].reverse().map((c) => (
                  <Tr key={c.id}>
                    <Td><span className="text-faint">#{c.id}</span> {c.startup} · {c.title} {c.phase === 'expired' && <Badge tone="negative">expired</Badge>}</Td>
                    <Td>{c.winner && <Acct a={c.winner} />}</Td>
                    <Td className="text-right">{fmtUsdc(c.paid, 4)}</Td>
                    <Td className="text-right">{c.results}/{c.target}</Td>
                    <Td className="text-right font-medium">{c.results ? fmtUsdc(BigInt(c.paid) / BigInt(c.results), 4) : '—'}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Creators’ records" description="From each creator’s account in the program" />
          <Table>
            <thead><tr><Th>Creator</Th><Th>Status</Th><Th className="text-right">Won</Th><Th className="text-right">Done</Th><Th className="text-right">Missed</Th><Th className="text-right">Buyers</Th><Th className="text-right">Paid (USDC)</Th></tr></thead>
            <tbody>
              {s.creators.map((c) => (
                <Tr key={c.wallet}>
                  <Td><span className="font-medium">{c.name}</span> <Acct a={c.wallet} className="text-xs" /></Td>
                  <Td><Badge tone={c.status === 'admitted' ? 'positive' : c.status === 'applied' ? 'neutral' : 'negative'}>{c.status}</Badge></Td>
                  <Td className="text-right">{c.won}</Td>
                  <Td className="text-right">{c.completed}</Td>
                  <Td className="text-right">{c.missed}</Td>
                  <Td className="text-right">{c.results}</Td>
                  <Td className="text-right">{fmtUsdc(c.paidTotal, 4)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>

      <article className="mx-auto w-full max-w-3xl border-t pt-10">
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-primary">Thesis</p>
        <h2 className="text-2xl font-semibold tracking-tight">Attention markets need evidence and spend-restricted treasuries</h2>
        <div className="mt-5 grid gap-4 text-[15px] leading-relaxed text-muted-foreground">
          <p>
            People will trade a token because a project is interesting, and that trading is real demand for the project’s story. Two
            things usually go wrong. Investors can’t tell a team that ships from one that only posts, so they trade on noise. And the
            fees and the founders’ allocation go to the founders, so the token becomes exit liquidity.
          </p>
          <p>
            Signalfire addresses both. Before you trade, each startup shows sourced evidence about its team: what the founder’s
            GitHub account and repository show, what the founder wallet has done onchain, and whether the repository links back to
            this exact token. The AI summary can only cite those items and labels its inferences. After you trade, 2% of every trade
            goes into a marketing treasury the founder cannot withdraw from; the only way out is a campaign that vetted creators bid
            for, holders approve, and that pays only as new buyers arrive.
          </p>
          <p>
            On Solana this is enforced rather than promised. The treasury is a token account owned by a program PDA, and the only
            instruction that moves it pays a milestone to the campaign’s winner after the spend policy checks it; every attempt
            lands in an onchain audit log. The mint has a fixed supply and no mint authority. The evidence bundle’s hash is pinned
            in the startup’s account so anyone can check that what they read is what was published.
          </p>
          <p>
            What this shows: fees in, treasury balances, campaigns funded, what each cost per new buyer, every creator’s record, and
            the evidence behind each team. What it does not show: this is devnet, the audience is simulated fan wallets and the demo
            creators are our own agents, so cost per buyer is a mechanism test, not a market price.
          </p>
        </div>
      </article>
    </div>
  );
}
