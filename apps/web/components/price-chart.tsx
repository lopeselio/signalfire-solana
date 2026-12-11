'use client';
import { useRef, useState } from 'react';
import { pricePerToken } from '@signalfire/core';
import type { Trade } from '@/lib/api';
import { ago, fmtTokens, fmtUsdc } from './shared';

// The price chart: one point per trade (the price the program recorded after it), oldest left. Prices follow the
// curve exactly, so this is the curve walked by real trades. Hover for a trade.

const W = 760, H = 260, PL = 12, PR = 72, PT = 16, PB = 26;
const toUsdc = (micro: string | bigint): number => Number(BigInt(micro)) / 1e6;

export function PriceChart({ trades, circulating, sym }: { trades: Trade[]; circulating: string; sym: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const pts: { p: number; t: Trade | null }[] = trades.map((t) => ({ p: toUsdc(t.price), t }));
  if (pts.length === 0) pts.push({ p: toUsdc(pricePerToken(BigInt(circulating))), t: null });
  const min = Math.min(...pts.map((x) => x.p)), max = Math.max(...pts.map((x) => x.p));
  const span = max - min || min * 0.1;
  const lo = Math.max(0, min - span * 0.12), hi = max + span * 0.12;
  const x = (i: number): number => PL + (pts.length === 1 ? (W - PL - PR) / 2 : (i / (pts.length - 1)) * (W - PL - PR));
  const y = (p: number): number => PT + (1 - (p - lo) / (hi - lo || 1)) * (H - PT - PB);
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(q.p).toFixed(1)}`).join(' ');
  const area = `${line} L${x(pts.length - 1).toFixed(1)},${H - PB} L${x(0).toFixed(1)},${H - PB} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + f * (hi - lo));
  const last = pts[pts.length - 1];
  const h = hover !== null ? pts[hover] : null;

  const onMove = (e: React.PointerEvent): void => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || pts.length < 2) return;
    const vx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((vx - PL) / (W - PL - PR)) * (pts.length - 1));
    setHover(Math.max(0, Math.min(pts.length - 1, i)));
  };

  return (
    <figure className="relative m-0">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-none select-none" role="img"
        aria-label={`${sym} price over the last ${trades.length} trades, now ${last.p.toFixed(6)} USDC`}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--primary)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray={i === 0 ? undefined : '2 4'} />
            <text x={W - PR + 8} y={y(v) + 3.5} fill="var(--faint)" fontSize="10.5" fontFamily="var(--font-mono)">{v.toFixed(6)}</text>
          </g>
        ))}
        <path d={area} fill="url(#pc-fill)" />
        <path d={line} fill="none" stroke="var(--primary)" strokeWidth="1.75" strokeLinejoin="round" />
        {pts.length <= 120 && pts.map((q, i) => q.t && (
          <circle key={i} cx={x(i)} cy={y(q.p)} r="2.4" fill={q.t.kind === 'sell' ? 'var(--negative)' : 'var(--positive)'} stroke="var(--surface)" strokeWidth="1" />
        ))}
        <line x1={PL} x2={W - PR} y1={y(last.p)} y2={y(last.p)} stroke="var(--primary)" strokeOpacity=".45" strokeDasharray="3 3" />
        <rect x={W - PR + 2} y={y(last.p) - 9} width={PR - 4} height="18" rx="3" fill="var(--primary)" />
        <text x={W - PR + 8} y={y(last.p) + 3.5} fill="var(--primary-foreground)" fontSize="10.5" fontWeight="600" fontFamily="var(--font-mono)">{last.p.toFixed(6)}</text>
        {h && hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} stroke="var(--border-strong)" />
            <circle cx={x(hover)} cy={y(h.p)} r="4" fill="var(--background)" stroke="var(--primary)" strokeWidth="2" />
          </g>
        )}
        <text x={PL} y={H - 8} fill="var(--faint)" fontSize="10.5">{trades.length} trades · oldest</text>
        <text x={W - PR} y={H - 8} fill="var(--faint)" fontSize="10.5" textAnchor="end">newest</text>
      </svg>
      {h?.t && hover !== null && (
        <div className="pointer-events-none absolute top-2 rounded-md border bg-surface-2/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: x(hover) > W / 2 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }}>
          <div className={h.t.kind === 'sell' ? 'font-medium text-negative' : 'font-medium text-positive'}>{h.t.kind === 'sell' ? 'Sell' : 'Buy'} {fmtTokens(h.t.tokens)} {sym}</div>
          <div className="num text-muted-foreground">{fmtUsdc(h.t.usdc, 4)} USDC · price {h.p.toFixed(6)}</div>
          <div className="text-faint">{ago(h.t.ts * 1000)}</div>
        </div>
      )}
    </figure>
  );
}
