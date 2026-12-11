import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { AppProvider } from '@/components/app-provider';
import { SiteFooter, SiteHeader } from '@/components/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Signalfire: back what a team has shipped, fund its marketing', template: '%s · Signalfire' },
  description: 'Attention tokens on Solana with sourced team evidence for investors, and trading fees that can only fund marketing campaigns chosen by holders. Not equity. Devnet only.',
  icons: { icon: '/icon.svg' },
};
export const viewport: Viewport = { themeColor: '#0a0a0c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <AppProvider>
          <SiteHeader />
          <main className="mx-auto max-w-[1280px] px-4 pt-8 md:px-6">{children}</main>
          <SiteFooter />
          <Toaster theme="dark" position="bottom-right" toastOptions={{ style: { background: 'var(--surface-2)', border: '1px solid var(--border-strong)', color: 'var(--foreground)' } }} />
        </AppProvider>
      </body>
    </html>
  );
}
