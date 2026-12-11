import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="grid place-items-center gap-4 py-24 text-center">
      <p className="text-xs font-medium uppercase tracking-wider text-primary">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Nothing here</h1>
      <Button asChild variant="outline"><Link href="/">Back to Signalfire</Link></Button>
    </div>
  );
}
