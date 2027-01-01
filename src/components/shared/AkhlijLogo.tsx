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
 * Official Akhlij Crest logo component rendering the single-gym crest image (LOGO_SRC)
 * across Login, sidebar, mobile headers, member cards, and thermal/A4 receipts.
 */
export const AkhlijLogo: React.FC<AkhlijLogoProps> = ({
  size = 36,
  variant = 'badge',
  className,
}) => {
  const isMono = variant === 'mono';

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
        isMono
          ? 'bg-white border border-black/25'
          : 'bg-[#12153B] border border-[#D4AF37]/65 shadow-sm',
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
          isMono && 'thermal-crest-logo'
        )}
      />
    </span>
  );
};
