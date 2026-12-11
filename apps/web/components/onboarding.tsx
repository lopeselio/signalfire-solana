'use client';
import { useState } from 'react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

// First-visit cards explaining the loop. Remembered in localStorage (which may be unavailable).

const KEY = 'signalfire.onboarded';
export function seenOnboarding(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
function markSeen(): void {
  try { localStorage.setItem(KEY, '1'); } catch { /* private window */ }
}

const CARDS = [
  { title: 'A startup launches an attention token', body: 'Anyone can buy or sell it with USDC on a bonding curve: the price rises as more is bought. All 1,000,000 tokens start on the curve, minting is switched off, and the founder gets none. It is not equity and not a claim on revenue.' },
  { title: 'Check the team before you buy', body: 'Each startup has an Evidence tab: the founder’s GitHub history, recent commits and releases, the founder wallet’s onchain record, and whether the repository names this token. Every item links to its source; the AI summary may only cite those items, and marks what is inference.' },
  { title: 'Every trade feeds a marketing treasury', body: '2% of each trade lands in the startup’s marketing treasury, a token account only the program controls. No instruction sends it to the founder. It can only pay creators for campaigns.' },
  { title: 'Creators bid, holders choose, results pay', body: 'Vetted creators seal bids on a brief, then reveal. The program picks the lowest reputation-weighted credible price; the holders’ council votes to fund it. As first-time buyers arrive through the creator’s link, three milestones pay out in USDC, each checked by the spend policy and logged onchain.' },
];

export function Onboarding({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [i, setI] = useState(0);
  const close = (): void => { markSeen(); onOpenChange(false); setI(0); };
  const c = CARDS[i];
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent>
        <div className="mb-5 grid grid-cols-4 gap-1" aria-hidden="true">
          {CARDS.map((_, k) => <span key={k} className={`h-0.5 rounded ${k <= i ? 'bg-primary' : 'bg-border-strong'}`} />)}
        </div>
        <p className="mb-1 text-xs text-faint">Step {i + 1} of {CARDS.length}</p>
        <DialogTitle className="text-lg font-semibold tracking-tight">{c.title}</DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.body}</DialogDescription>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={close}>Skip</Button>
          {i > 0 && <Button variant="outline" size="sm" onClick={() => setI(i - 1)}>Back</Button>}
          {i < CARDS.length - 1 ? <Button size="sm" onClick={() => setI(i + 1)}>Next</Button> : <Button size="sm" onClick={close}>Start exploring</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
