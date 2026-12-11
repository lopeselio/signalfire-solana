import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva('inline-flex items-center gap-1 rounded px-1.5 py-px text-[11px] font-medium leading-4 whitespace-nowrap border', {
  variants: {
    tone: {
      neutral: 'border-border-strong bg-surface-2 text-muted-foreground',
      positive: 'border-positive/30 bg-positive/10 text-positive',
      negative: 'border-negative/30 bg-negative/10 text-negative',
      warning: 'border-warning/30 bg-warning/10 text-warning',
      primary: 'border-primary/30 bg-primary/10 text-primary',
      info: 'border-info/30 bg-info/10 text-info',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export type Tone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;
export function Badge({ className, tone, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
