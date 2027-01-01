import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
  dir?: 'rtl' | 'ltr';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<DrawerProps['size']>, string> = {
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
};

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = React.useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isMobile;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onOpenChange,
  title,
  description,
  footer,
  children,
  size = 'lg',
  dir,
  className,
}) => {
  const isMobile = useIsMobileViewport();
  const resolvedDir =
    dir ?? (typeof document !== 'undefined' && document.documentElement.dir === 'ltr' ? 'ltr' : 'rtl');

  const slideInitial = isMobile
    ? { y: '100%', x: 0 }
    : { x: resolvedDir === 'rtl' ? '-100%' : '100%', y: 0 };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="no-print fixed inset-0 z-50 bg-[var(--bg-overlay)] backdrop-blur-[3px]"
              />
            </DialogPrimitive.Overlay>

            <DialogPrimitive.Content asChild forceMount>
              <motion.div
                initial={slideInitial}
                animate={{ x: 0, y: 0 }}
                exit={slideInitial}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  'no-print fixed z-50 flex flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-popover)] outline-none',
                  'inset-x-0 bottom-0 max-h-[92vh] rounded-t-2xl border-t border-[var(--border-line)]',
                  'sm:inset-x-auto sm:inset-y-0 sm:end-0 sm:h-full sm:max-h-screen sm:w-full sm:rounded-none sm:border-t-0 sm:border-s sm:border-[var(--border-line)]',
                  SIZE_CLASSES[size],
                  className
                )}
              >
                <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
                  <div className="h-1.5 w-12 rounded-full bg-[var(--border-strong)]" />
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-[var(--border-line)] px-5 py-4 shrink-0">
                  <div className="min-w-0">
                    <DialogPrimitive.Title className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
                      {title}
                    </DialogPrimitive.Title>
                    {description && (
                      <DialogPrimitive.Description className="mt-1 text-sm text-[var(--text-muted)]">
                        {description}
                      </DialogPrimitive.Description>
                    )}
                  </div>
                  <DialogPrimitive.Close
                    aria-label="Close"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </DialogPrimitive.Close>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

                {footer && (
                  <div className="border-t border-[var(--border-line)] bg-[var(--bg-surface-2)] px-5 py-4 shrink-0">
                    {footer}
                  </div>
                )}
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
};
