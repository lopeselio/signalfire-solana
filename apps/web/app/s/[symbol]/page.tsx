import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StartupPage } from '@/components/startup/startup-page';

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }): Promise<Metadata> {
  const { symbol } = await params;
  return { title: `${symbol.toUpperCase()}: evidence, market and treasury` };
}

export default async function Page({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return <Suspense><StartupPage symbol={symbol.toUpperCase()} /></Suspense>;
}
