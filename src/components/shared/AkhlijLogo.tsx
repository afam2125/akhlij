import React from 'react';
import { cn } from '@/lib/utils';

export type AkhlijLogoVariant = 'badge' | 'brand' | 'mono';

interface AkhlijLogoProps {
  size?: number;
  variant?: AkhlijLogoVariant;
  className?: string;
}

/**
 * Reusable geometric vector monogram combining a stylized "A"
 * with a clean horizontal barbell/dumbbell crossbar.
 * Scales sharply from 24px headers to 512px PWA icons and monochrome thermal receipts.
 */
export const AkhlijLogo: React.FC<AkhlijLogoProps> = ({
  size = 36,
  variant = 'badge',
  className,
}) => {
  if (variant === 'mono') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn('shrink-0 text-black', className)}
      >
        <rect x="2" y="2" width="60" height="60" rx="14" stroke="currentColor" strokeWidth="3.5" />
        {/* Stylized A legs */}
        <path
          d="M21 48L32 15L43 48"
          stroke="currentColor"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Barbell crossbar + compact end plates */}
        <line x1="14" y1="36" x2="50" y2="36" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="11" y="29" width="5" height="14" rx="2" fill="currentColor" />
        <rect x="48" y="29" width="5" height="14" rx="2" fill="currentColor" />
      </svg>
    );
  }

  if (variant === 'brand') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn('shrink-0', className)}
      >
        {/* Stylized A legs */}
        <path
          d="M20 49L32 14L44 49"
          stroke="currentColor"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Emerald barbell crossbar + end plates */}
        <line x1="12" y1="36" x2="52" y2="36" stroke="#10B981" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="8" y="28.5" width="5.5" height="15" rx="2.2" fill="#10B981" />
        <rect x="50.5" y="28.5" width="5.5" height="15" rx="2.2" fill="#10B981" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <rect width="64" height="64" rx="16" fill="#0F172A" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="#10B981" strokeOpacity="0.45" strokeWidth="2" />
      {/* Subtle geometric diagonal base */}
      <path d="M18 49L32 14L46 49" stroke="#F8FAFC" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Athletic Emerald barbell crossbar + plates */}
      <line x1="13" y1="36.5" x2="51" y2="36.5" stroke="#10B981" strokeWidth="4.4" strokeLinecap="round" />
      <rect x="9.5" y="29" width="5" height="15" rx="2" fill="#10B981" />
      <rect x="49.5" y="29" width="5" height="15" rx="2" fill="#10B981" />
    </svg>
  );
};
