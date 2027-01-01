import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl text-[15px] font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-volt)]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-canvas)] disabled:pointer-events-none disabled:opacity-45 cursor-pointer active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'border border-[var(--btn-primary-border)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] shadow-[var(--shadow-card)] hover:bg-[var(--btn-primary-hover)]',
        emerald:
          'border border-[var(--btn-primary-border)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] shadow-[var(--shadow-card)] hover:bg-[var(--btn-primary-hover)]',
        indigo:
          'border border-[var(--btn-primary-border)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] shadow-[var(--shadow-card)] hover:bg-[var(--btn-primary-hover)]',
        cyan:
          'bg-[var(--accent-cyan)] text-[#090d14] hover:brightness-110',
        whatsapp:
          'bg-[#25D366] text-[#052e16] font-extrabold hover:bg-[#2ee070]',
        destructive:
          'bg-[var(--accent-rose)] text-[#090d14] font-extrabold hover:brightness-110',
        warning:
          'bg-[var(--accent-amber)] text-[#090d14] font-extrabold hover:brightness-110',
        outline:
          'border border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent-volt-border)]',
        secondary:
          'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-line)] hover:bg-[var(--bg-surface-hover)]',
        ghost:
          'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]',
        link:
          'text-[var(--accent-volt)] underline-offset-4 hover:underline',
      },
      size: {
        default: 'min-h-[44px] h-11 px-4 py-2',
        sm: 'min-h-[38px] h-9.5 rounded-xl px-3.5 text-sm font-semibold',
        lg: 'min-h-[48px] h-12 rounded-xl px-5 text-base font-bold',
        touch: 'min-h-[48px] h-12 rounded-xl px-5 text-[15px] font-bold',
        icon: 'h-10 w-10 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
