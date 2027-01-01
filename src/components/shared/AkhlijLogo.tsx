import React from 'react';
import { LOGO_SRC, GYM_NAMES } from '@/config/gym';
import { cn } from '@/lib/utils';

export type AkhlijLogoVariant = 'badge' | 'brand' | 'mono';

interface AkhlijLogoProps {
  size?: number;
  variant?: AkhlijLogoVariant;
  className?: string;
}

/**
 * Official Akhlij Crest logo component rendering LOGO_SRC inside a clean
 * rounded light container (bg-white/95, gold hairline border) on dark surfaces
 * so a white-background crest integrates cleanly without harsh cutout edges.
 */
export const AkhlijLogo: React.FC<AkhlijLogoProps> = ({
  size = 36,
  variant = 'badge',
  className,
}) => {
  const isMono = variant === 'mono';
  const paddingClass = size >= 56 ? 'p-1.5' : size >= 38 ? 'p-1' : 'p-0.5';

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden',
        isMono
          ? 'bg-white border border-black/25 rounded-lg p-0.5'
          : cn('bg-white/95 rounded-2xl border border-[#D4AF37]/50 shadow-sm', paddingClass),
        className
      )}
    >
      <img
        src={LOGO_SRC}
        alt={GYM_NAMES.fr}
        width={size}
        height={size}
        loading="eager"
        decoding={isMono ? 'sync' : 'async'}
        referrerPolicy="no-referrer"
        className={cn(
          'w-full h-full object-contain rounded-xl',
          isMono && 'thermal-crest-logo rounded-md'
        )}
      />
    </span>
  );
};
