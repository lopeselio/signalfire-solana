'use client';
import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, type WireItem } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ago, Empty, useNow } from './shared';
import { Card, CardHeader } from './ui/card';

// The wire: what the agents just did onchain, newest first, with transaction links.

const DOT: Record<string, string> = {
  bid: 'bg-primary', reveal: 'bg-primary', brief: 'bg-primary', apply: 'bg-primary',
  settle: 'bg-info', vote: 'bg-info', vet: 'bg-info', revoke: 'bg-negative',
  trade: 'bg-positive', payout: 'bg-positive',
  expire: 'bg-negative',
};

export function Wire({ limit = 12, campaign, startup, className }: { limit?: number; campaign?: number; startup?: string; className?: string }) {
  const [items, setItems] = useState<(WireItem & { startup?: string })[] | null>(null);
  const [err, setErr] = useState(false);
  const now = useNow(5000);
  useEffect(() => {
    let on = true;
    const load = (): void => { api<WireItem[]>('/wire').then((w) => { if (on) { setItems(w); setErr(false); } }).catch(() => on && setErr(true)); };
    load();
    const t = setInterval(load, 6000);
    return () => { on = false; clearInterval(t); };
  }, []);
  const list = (items ?? [])
    .filter((w) => (campaign === undefined || w.campaign === campaign) && (startup === undefined || !w.startup || w.startup === startup))
    .slice(0, limit);
  return (
    <Card className={className} aria-label="Agent activity">
      <CardHeader
        title={<span className="flex items-center gap-2"><span className="live-dot size-1.5 rounded-full bg-positive" aria-hidden="true" />Live activity</span>}
        description="Agents acting onchain, newest first"
      />
      {err && !items && <Empty>The activity feed is unavailable right now.</Empty>}
      {items && list.length === 0 && <Empty>Quiet for now. The agents act every 20 seconds or so.</Empty>}
      {!items && !err && <Empty>Loading…</Empty>}
      <ol className="divide-y divide-border/60">
        {list.map((w, k) => (
          <li key={`${w.at}-${k}`} className="grid grid-cols-[8px_1fr_auto] items-baseline gap-x-3 px-4 py-2.5 text-[13px]">
            <span className={cn('size-1.5 translate-y-[-1px] rounded-full bg-faint', DOT[w.kind])} aria-hidden="true" />
            <span className="min-w-0 [overflow-wrap:anywhere]"><span className="font-medium text-foreground">{w.who}</span> <span className="text-muted-foreground">{w.what}</span></span>
            <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-faint">
              {ago(w.at, now)}
              {w.url && <a href={w.url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary" aria-label="Transaction"><ExternalLink className="size-3" /></a>}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
