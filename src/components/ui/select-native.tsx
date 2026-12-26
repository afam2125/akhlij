import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type NativeSelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        className={cn(
          'flex h-11 min-h-[44px] w-full appearance-none rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] ps-3.5 pe-9 py-2 text-[15px] text-[var(--text-primary)] transition-colors focus-visible:outline-none focus-visible:border-[var(--accent-volt)] focus-visible:ring-2 focus-visible:ring-[var(--accent-volt)]/25 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 end-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
    </div>
  )
);
NativeSelect.displayName = 'NativeSelect';
