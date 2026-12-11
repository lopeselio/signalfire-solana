import type { Metadata } from 'next';
import { Discover } from '@/components/discover';

export const metadata: Metadata = { title: 'Discover startups' };

export default function Page() {
  return <Discover />;
}
