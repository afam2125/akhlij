import React, { useState } from 'react';
import { cn } from '@/lib/utils';

export type AkhlijLogoVariant = 'badge' | 'brand' | 'mono';

interface AkhlijLogoProps {
  size?: number;
  variant?: AkhlijLogoVariant;
  className?: string;
}

/**
 * Official Akhlij Crest logo component backed by local offline `/akhlij-logo.png`.
 * Features a subtle navy (#12153B) / gold (#D4AF37) border fallback and an
 * automatic crisp SVG fallback if the PNG ever fails to decode.
 */
export const AkhlijLogo: React.FC<AkhlijLogoProps> = ({
  size = 36,
  variant = 'badge',
  className,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isMono = variant === 'mono';

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
        isMono
          ? 'bg-white border border-black/15'
          : 'bg-[#12153B] border border-[#D4AF37]/60 shadow-sm',
        className
      )}
    >
      {!imgFailed ? (
        <img
          src="/akhlij-logo.png"
          alt="Salle de sport Akhlij"
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={cn(
            'w-full h-full object-contain rounded-xl',
            isMono && 'thermal-crest-logo'
          )}
        />
      ) : (
        <svg
          width="70%"
          height="70%"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={isMono ? 'text-black' : 'text-[#D4AF37]'}
        >
          <path
            d="M32 6L54 16V34C54 46.5 44.5 55.5 32 59C19.5 55.5 10 46.5 10 34V16L32 6Z"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M22 44L32 18L42 44"
            stroke="currentColor"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="15"
            y1="34"
            x2="49"
            y2="34"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
};
