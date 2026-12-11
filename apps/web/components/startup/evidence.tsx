'use client';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CircleAlert, ExternalLink, FileJson, Fingerprint, GitBranch, Link2, Wallet as WalletIcon, BarChart3 } from 'lucide-react';
import { api, type EvidenceBundle, type Item, type Startup } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Acct, Empty, Tx, WrittenBy, ago } from '../shared';
import { Badge } from '../ui/badge';
import { Card, CardBody, CardHeader } from '../ui/card';

// The team evidence panel (Solana RFS: discovery and trading for onchain startup fundraising). Every item is one
// checkable fact with its source link. The summary may cite only these items, and says which sentences are
// inference. The bundle's sha256 is pinned onchain; this page recomputes it in the browser and compares.

const SOURCES: Record<string, { label: string; icon: typeof GitBranch }> = {
  github: { label: 'GitHub', icon: GitBranch },
  link: { label: 'Repository ↔ token link', icon: Link2 },
  chain: { label: 'Founder wallet and mint (devnet)', icon: WalletIcon },
  market: { label: 'This token’s market', icon: BarChart3 },
};

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const show = (v: Item['value']): string => (v === true ? 'yes' : v === false ? 'no' : v === null ? '—' : typeof v === 'number' ? v.toLocaleString() : v);

export function Evidence({ s }: { s: Startup }) {
  const [e, setE] = useState<EvidenceBundle | null | 'none'>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    api<EvidenceBundle>(`/evidence/${s.symbol}`).then((x) => on && setE(x)).catch(() => on && setE('none'));
    return () => { on = false; };
  }, [s.symbol]);
  useEffect(() => {
    if (e && e !== 'none') void sha256(canonical(e.bundle)).then(setLocal);
  }, [e]);
  const groups = useMemo(() => {
    if (!e || e === 'none') return [];
    const by = new Map<string, Item[]>();
    for (const it of e.bundle.items) by.set(it.source, [...(by.get(it.source) ?? []), it]);
    return ['link', 'github', 'chain', 'market'].filter((k) => by.has(k)).map((k) => ({ key: k, items: by.get(k)! }));
  }, [e]);

  if (e === null) return <Card><Empty>Loading the evidence bundle…</Empty></Card>;
  if (e === 'none') return <Card><Empty>No evidence bundle has been built for {s.symbol} yet. A scout builds one with <code>pnpm evidence {s.symbol} --publish</code>.</Empty></Card>;

  const b = e.bundle;
  const onchain = s.evidence.hash && !/^0+$/.test(s.evidence.hash) ? s.evidence.hash : null;
  const matches = onchain !== null && onchain === e.hash && local === e.hash;
  const cites = new Set(focus ? b.summary.sentences.find((x) => x.text === focus)?.cites ?? [] : []);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 gap-6">
        <Card>
          <CardHeader title="Summary" description="Written only from the items below. Hover a sentence to see what it rests on." action={<WrittenBy model={b.summary.model} />} />
          <CardBody>
            <ol className="grid gap-2.5">
              {b.summary.sentences.map((x) => (
                <li key={x.text} onMouseEnter={() => setFocus(x.text)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(x.text)} onBlur={() => setFocus(null)} tabIndex={0}
                  className={cn('grid grid-cols-[72px_1fr] gap-3 rounded-md px-2 py-1.5 text-[14px] leading-relaxed outline-none', focus === x.text && 'bg-surface-2')}>
                  <span><Badge tone={x.kind === 'fact' ? 'positive' : 'warning'}>{x.kind}</Badge></span>
                  <span>
                    <span className={x.kind === 'inference' ? 'text-muted-foreground italic' : 'text-foreground'}>{x.text}</span>
                    <span className="ml-2 font-mono text-[11px] text-faint">[{x.cites.join(', ')}]</span>
                  </span>
                </li>
              ))}
            </ol>
            {b.summary.sentences.length === 0 && <p className="text-sm text-muted-foreground">No sentence survived the citation check.</p>}
          </CardBody>
        </Card>

        {groups.map((g) => {
          const src = SOURCES[g.key] ?? { label: g.key, icon: FileJson };
          return (
            <Card key={g.key}>
              <CardHeader title={<span className="flex items-center gap-2"><src.icon className="size-4 text-muted-foreground" />{src.label}</span>} />
              <ul className="divide-y divide-border/60">
                {g.items.map((it) => (
                  <li key={it.id} className={cn('grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-0.5 px-4 py-2.5 text-[13px] transition-colors', cites.has(it.id) && 'bg-primary/[0.08]')}>
                    <span className="text-muted-foreground">{it.label}</span>
                    <span className={cn('num text-right font-medium', it.value === true && 'text-positive', it.value === false && it.source === 'link' && 'text-warning')}>{show(it.value)}</span>
                    <span className="flex items-center gap-2 font-mono text-[11px] text-faint">{it.id}</span>
                    <a href={it.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 justify-self-end text-[11px] text-muted-foreground hover:text-primary">source<ExternalLink className="size-3" /></a>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:sticky lg:top-20">
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Fingerprint className="size-4 text-muted-foreground" />Is this the published bundle?</span>} />
          <CardBody className="grid gap-3 text-[13px]">
            {matches ? (
              <p className="flex items-start gap-2 text-positive"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />The sha256 of this bundle, computed in your browser, matches the hash pinned onchain.</p>
            ) : onchain ? (
              <p className="flex items-start gap-2 text-warning"><CircleAlert className="mt-0.5 size-4 shrink-0" />The onchain hash is for a different version of this bundle: it was rebuilt after it was last published.</p>
            ) : (
              <p className="flex items-start gap-2 text-warning"><CircleAlert className="mt-0.5 size-4 shrink-0" />Not published onchain yet. Treat it as a draft.</p>
            )}
            <dl className="grid gap-1.5 text-xs">
              <div><dt className="text-faint">Computed here</dt><dd className="break-all font-mono text-muted-foreground">{local ?? '…'}</dd></div>
              <div><dt className="text-faint">Onchain (startup account)</dt><dd className="break-all font-mono text-muted-foreground">{onchain ?? 'none'}</dd></div>
              {s.evidence.at > 0 && <div><dt className="text-faint">Published</dt><dd className="text-muted-foreground">{ago(s.evidence.at * 1000)}{e.tx && <> · <Tx sig={e.tx} /></>}</dd></div>}
              <div><dt className="text-faint">Built</dt><dd className="text-muted-foreground">{ago(Date.parse(b.builtAt))} · {b.items.length} items</dd></div>
            </dl>
            <p className="flex flex-wrap gap-x-3 border-t pt-3 text-xs">
              <a href={`/api/evidence/${s.symbol}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground hover:text-primary"><FileJson className="size-3.5" />Raw bundle (JSON)</a>
              <span className="text-faint">Hash: sha256 of <code>bundle</code> with sorted keys and no whitespace.</span>
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="What this can’t tell you" />
          <CardBody>
            <ul className="grid gap-2 text-xs leading-relaxed text-muted-foreground">
              {b.limits.map((l) => <li key={l} className="flex gap-2"><span className="mt-1.5 size-1 shrink-0 rounded-full bg-faint" />{l}</li>)}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Claimed by the founder" />
          <CardBody className="grid gap-1.5 text-xs text-muted-foreground">
            <p>Founder wallet <Acct a={b.founder} /></p>
            <p>GitHub {b.github ? <a className="text-foreground hover:text-primary" href={`https://github.com/${b.github}`} target="_blank" rel="noreferrer">{b.github}</a> : 'none claimed'}</p>
            <p>Repository {b.repo ? <a className="text-foreground hover:text-primary" href={`https://github.com/${b.repo}`} target="_blank" rel="noreferrer">{b.repo}</a> : 'none claimed'}</p>
            <p className="mt-1 text-faint">To verify the link, the repository adds <code>signalfire.json</code> with <code>{`{"mint": "${s.mint.slice(0, 6)}…"}`}</code>.</p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
