'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CircleHelp, LogOut, Menu, Wallet, X } from 'lucide-react';
import { acctUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApp } from './app-provider';
import { Onboarding, seenOnboarding } from './onboarding';
import { ConnectDialog, fmtUsdc, short } from './shared';
import { Button } from './ui/button';

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('size-5', className)}>
      <rect width="24" height="24" rx="6" fill="var(--primary)" />
      <path d="M12 4.5c1.9 2.6 4.2 4.3 4.2 7.8a4.2 4.2 0 0 1-8.4 0c0-2.2 1.6-3.4 2.4-5.4 1 1.2 1.2 2.2 1.2 3.2.9-1.4.9-3.3.6-5.6z" fill="var(--primary-foreground)" />
      <rect x="6" y="18.2" width="12" height="1.6" rx=".8" fill="var(--primary-foreground)" opacity=".55" />
    </svg>
  );
}

export function SiteHeader() {
  const { me, account, setConnectOpen, disconnect, busy } = useApp();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => { if (!seenOnboarding()) setHelp(true); }, []);
  useEffect(() => setOpen(false), [path]);

  const nav = [
    { href: '/discover', label: 'Discover', on: path.startsWith('/discover') || path.startsWith('/s/') },
    { href: '/creators', label: 'Creators', on: path.startsWith('/creators') },
    { href: '/dashboard', label: 'Dashboard', on: path.startsWith('/dashboard') },
    { href: '/launch', label: 'Launch', on: path.startsWith('/launch') },
  ];

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-6 px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight"><Logo />Signalfire</Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.on ? 'page' : undefined}
              className={cn('rounded-md px-3 py-1.5 text-sm transition-colors', n.on ? 'bg-surface-2 text-foreground' : 'text-muted-foreground hover:text-foreground')}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-warning/30 px-2 py-0.5 text-[11px] font-medium text-warning sm:inline-flex" title="Everything here runs on Solana devnet. No real money.">
            <span className="size-1.5 rounded-full bg-warning" />Devnet
          </span>
          <Button variant="ghost" size="icon" onClick={() => setHelp(true)} aria-label="How Signalfire works"><CircleHelp /></Button>
          {account ? (
            <div className="flex items-center gap-1 rounded-md border bg-surface pl-3">
              <a href={acctUrl(account)} target="_blank" rel="noreferrer" className="hidden flex-col leading-tight sm:flex">
                <span className="font-mono text-xs" title={account}>{short(account)}</span>
                {me && <span className="num text-[11px] text-muted-foreground">{fmtUsdc(me.usdc)} USDC · {(Number(me.sol) / 1e9).toFixed(3)} SOL</span>}
              </a>
              <span className="font-mono text-xs sm:hidden">{short(account)}</span>
              <Button variant="ghost" size="icon" onClick={() => void disconnect()} aria-label="Disconnect" title="Disconnect"><LogOut /></Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => setConnectOpen(true)} disabled={!!busy}><Wallet />Connect</Button>
          )}
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>{open ? <X /> : <Menu />}</Button>
        </div>
      </div>
      {open && (
        <nav className="grid gap-1 border-t px-4 py-3 md:hidden" aria-label="Main">
          {nav.map((n) => <Link key={n.href} href={n.href} className={cn('rounded-md px-3 py-2 text-sm', n.on ? 'bg-surface-2 text-foreground' : 'text-muted-foreground')}>{n.label}</Link>)}
        </nav>
      )}
      <Onboarding open={help} onOpenChange={setHelp} />
      <ConnectDialog />
    </header>
  );
}

const PROGRAM = 'BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF';
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between md:px-6">
        <p>Runs on Solana devnet. Program <a className="font-mono hover:text-foreground" href={acctUrl(PROGRAM)} target="_blank" rel="noreferrer">{short(PROGRAM)}</a> · <a className="hover:text-foreground" href="https://github.com/lopeselio/signalfire-solana" target="_blank" rel="noreferrer">source</a></p>
        <p>Attention tokens are not equity and not a claim on revenue. No real money.</p>
      </div>
    </footer>
  );
}
