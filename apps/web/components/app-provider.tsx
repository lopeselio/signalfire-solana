'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { api, txUrl, type Built, type Me, type State } from '@/lib/api';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

// The app's shared state: the chain snapshot from /api/state (polled), the connected wallet and its balances, and
// `act`, the one way the app asks for a signature: the server builds and simulates the transaction, this shows what
// it does, the wallet signs, the server submits it.

export type TxRequest = { kind: string } & Record<string, unknown>;
export interface AppCtx {
  state: State | null;
  stateError: string | null;
  me: Me | null;
  account: string | null;
  connectOpen: boolean;
  setConnectOpen: (o: boolean) => void;
  connected: (address: string) => void;
  disconnect: () => Promise<void>;
  refresh: () => void;
  /** build, show, sign, send. Resolves to the signature, or null if cancelled or failed (a toast says why). */
  act: (label: string, req: TxRequest) => Promise<string | null>;
  busy: string | null;
}

const Ctx = createContext<AppCtx | null>(null);
export const useApp = (): AppCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
};

const wallet = () => import('@/lib/wallet');

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [stateError, setStateError] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [review, setReview] = useState<{ label: string; built: Built; resolve: (ok: boolean) => void } | null>(null);

  const inflight = useRef(false);
  const loadState = useCallback(() => {
    if (inflight.current) return;
    inflight.current = true;
    api<State>('/state')
      .then((s) => { setState(s); setStateError(null); })
      .catch((e: Error) => setStateError(e.message))
      .finally(() => { inflight.current = false; });
  }, []);
  const loadMe = useCallback((a: string | null) => {
    if (!a) { setMe(null); return; }
    api<Me>(`/me/${a}`).then(setMe).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadState();
    const t = setInterval(loadState, 6000);
    return () => clearInterval(t);
  }, [loadState]);
  useEffect(() => {
    loadMe(account);
    if (!account) return;
    const t = setInterval(() => loadMe(account), 15000);
    return () => clearInterval(t);
  }, [account, loadMe]);

  // Reconnect to last time's wallet, and follow account switches inside it.
  useEffect(() => {
    let off: (() => void) | undefined;
    void (async () => {
      const w = await wallet();
      const a = await w.restore();
      if (a) {
        setAccount(a);
        off = w.onAccountChange(setAccount);
      }
    })();
    return () => off?.();
  }, []);

  const connected = useCallback((a: string) => {
    setAccount(a);
    setConnectOpen(false);
    void wallet().then((w) => w.onAccountChange(setAccount));
    toast.success(`Connected ${a.slice(0, 4)}…${a.slice(-4)}`);
  }, []);

  const disconnect = useCallback(async () => {
    await (await wallet()).disconnect();
    setAccount(null);
    setMe(null);
  }, []);

  const refresh = useCallback(() => { loadState(); loadMe(account); }, [loadState, loadMe, account]);

  const act: AppCtx['act'] = useCallback(async (label, req) => {
    if (!account) { setConnectOpen(true); return null; }
    setBusy(label);
    const id = toast.loading(`${label}: simulating…`);
    try {
      const built = await api<Built>('/tx', { ...req, wallet: account });
      toast.dismiss(id);
      const ok = await new Promise<boolean>((resolve) => setReview({ label, built, resolve }));
      setReview(null);
      if (!ok) return null;
      const id2 = toast.loading(`${label}: confirm in your wallet…`);
      try {
        const signed = await (await wallet()).signTransaction(built.tx);
        toast.loading(`${label}: sending…`, { id: id2 });
        const r = await api<{ signature: string }>('/send', { tx: signed });
        toast.success(`${label}: done`, {
          id: id2,
          action: { label: 'View tx', onClick: () => window.open(txUrl(r.signature), '_blank', 'noopener') },
          duration: 9000,
        });
        setTimeout(refresh, 1200);
        return r.signature;
      } catch (e) {
        const msg = (e as Error).message ?? '';
        toast.error(`${label} failed`, { id: id2, description: /reject|denied|cancel/i.test(msg) ? 'You declined in the wallet.' : msg, duration: 14000 });
        return null;
      }
    } catch (e) {
      toast.error(`${label}: the simulation failed, nothing was sent`, { id, description: (e as Error).message, duration: 14000 });
      return null;
    } finally {
      setBusy(null);
    }
  }, [account, refresh]);

  return (
    <Ctx.Provider value={{ state, stateError, me, account, connectOpen, setConnectOpen, connected, disconnect, refresh, act, busy }}>
      {children}
      <Dialog open={!!review} onOpenChange={(o) => { if (!o) review?.resolve(false); }}>
        <DialogContent>
          <p className="mb-1 text-xs text-faint">Simulated on devnet{review?.built.units ? ` · ${review.built.units.toLocaleString()} compute units` : ''}</p>
          <DialogTitle className="text-lg font-semibold tracking-tight">{review?.label}</DialogTitle>
          <DialogDescription asChild>
            <ul className="mt-3 grid gap-1.5 text-sm leading-relaxed text-muted-foreground">
              {review?.built.summary.map((x) => <li key={x} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />{x}</li>)}
            </ul>
          </DialogDescription>
          <p className="mt-4 text-xs text-faint">Your wallet pays the network fee (a fraction of a cent in devnet SOL). Check the same details in your wallet before you approve.</p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => review?.resolve(false)}>Cancel</Button>
            <Button size="sm" onClick={() => review?.resolve(true)}>Sign in wallet</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
