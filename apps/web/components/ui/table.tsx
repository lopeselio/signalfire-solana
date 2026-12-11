import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn('w-full border-collapse text-[13px] num', className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<'th'>) {
  return <th className={cn('h-9 border-b px-3 text-left text-[11px] font-medium uppercase tracking-wide text-faint whitespace-nowrap first:pl-4 last:pr-4', className)} {...props} />;
}
export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('border-b border-border/70 px-3 py-2.5 align-middle first:pl-4 last:pr-4', className)} {...props} />;
}
export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cn('transition-colors hover:bg-surface-2/60 [&:last-child>td]:border-b-0', className)} {...props} />;
}
