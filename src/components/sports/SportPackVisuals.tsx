import React from 'react';
import { Crown, Dumbbell, Flame, Star } from 'lucide-react';
import type { SportPlan } from '@/types/gym';
import { cn } from '@/lib/utils';

export type SportPackKind =
  | 'musculation'
  | 'martial_adults'
  | 'martial_kids'
  | 'combo';

export function detectSportPackKind(
  plan: Pick<SportPlan, 'nameAr' | 'nameFr' | 'category'>
): SportPackKind {
  const combined = `${plan.nameFr || ''} ${plan.nameAr || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Accès Complet / Combo
  if (
    combined.includes('complet') ||
    combined.includes('combo') ||
    combined.includes('full') ||
    combined.includes('tout') ||
    combined.includes('شامل') ||
    combined.includes('كامل') ||
    combined.includes('الكل')
  ) {
    return 'combo';
  }

  // Martial Arts
  const isMartial =
    combined.includes('martial') ||
    combined.includes('karate') ||
    combined.includes('taekwondo') ||
    combined.includes('judo') ||
    combined.includes('kick') ||
    combined.includes('box') ||
    combined.includes('mma') ||
    combined.includes('kung') ||
    combined.includes('فنون') ||
    combined.includes('قتال') ||
    combined.includes('كاراتي') ||
    combined.includes('تايكوندو') ||
    combined.includes('جودو') ||
    combined.includes('ملاكم');

  if (isMartial) {
    const looksKids =
      plan.category === 'kids' ||
      combined.includes('enfant') ||
      combined.includes('junior') ||
      combined.includes('kid') ||
      combined.includes('طفل') ||
      combined.includes('أطفال') ||
      combined.includes('صغار');
    return looksKids ? 'martial_kids' : 'martial_adults';
  }

  return 'musculation';
}

export interface PackVisualTheme {
  topBorderClass: string;
  iconBoxClass: string;
  watermarkColorClass: string;
  cornerTintClass: string;
  borderHoverClass: string;
}

export function getPackVisualTheme(kind: SportPackKind): PackVisualTheme {
  switch (kind) {
    case 'martial_adults':
      return {
        topBorderClass: 'border-t-rose-500',
        iconBoxClass:
          'border-rose-500/35 bg-rose-500/14 text-rose-600 [.dark_&]:text-rose-400',
        watermarkColorClass: 'text-rose-600 [.dark_&]:text-rose-300',
        cornerTintClass:
          'bg-gradient-to-br from-rose-500/[0.11] via-rose-500/[0.03] to-transparent [.dark_&]:from-rose-500/[0.15] [.dark_&]:via-rose-500/[0.04]',
        borderHoverClass: 'hover:border-rose-500/45',
      };
    case 'martial_kids':
      return {
        topBorderClass: 'border-t-sky-500',
        iconBoxClass:
          'border-sky-500/35 bg-sky-500/14 text-sky-600 [.dark_&]:text-sky-400',
        watermarkColorClass: 'text-sky-600 [.dark_&]:text-sky-300',
        cornerTintClass:
          'bg-gradient-to-br from-sky-500/[0.12] via-cyan-500/[0.03] to-transparent [.dark_&]:from-sky-500/[0.16] [.dark_&]:via-cyan-500/[0.04]',
        borderHoverClass: 'hover:border-sky-500/45',
      };
    case 'combo':
      return {
        topBorderClass: 'border-t-emerald-400',
        iconBoxClass:
          'border-teal-400/45 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-700 [.dark_&]:text-emerald-300',
        watermarkColorClass: 'text-teal-700 [.dark_&]:text-emerald-300',
        cornerTintClass:
          'bg-gradient-to-br from-emerald-500/[0.14] via-teal-500/[0.06] to-transparent [.dark_&]:from-emerald-500/[0.20] [.dark_&]:via-teal-500/[0.08]',
        borderHoverClass: 'hover:border-emerald-400/55',
      };
    case 'musculation':
    default:
      return {
        topBorderClass: 'border-t-emerald-500',
        iconBoxClass:
          'border-emerald-500/35 bg-emerald-500/14 text-emerald-700 [.dark_&]:text-emerald-400',
        watermarkColorClass: 'text-slate-700 [.dark_&]:text-emerald-200',
        cornerTintClass:
          'bg-gradient-to-br from-emerald-500/[0.09] via-slate-500/[0.03] to-transparent [.dark_&]:from-emerald-500/[0.12] [.dark_&]:via-slate-400/[0.04]',
        borderHoverClass: 'hover:border-emerald-500/45',
      };
  }
}

export const SportPackIcon: React.FC<{
  kind: SportPackKind;
  className?: string;
}> = ({ kind, className }) => {
  switch (kind) {
    case 'martial_adults':
      return <Flame className={cn('h-5.5 w-5.5', className)} strokeWidth={2.2} />;
    case 'martial_kids':
      return <Star className={cn('h-5.5 w-5.5', className)} strokeWidth={2.2} />;
    case 'combo':
      return <Crown className={cn('h-5.5 w-5.5', className)} strokeWidth={2.2} />;
    case 'musculation':
    default:
      return <Dumbbell className={cn('h-5.5 w-5.5', className)} strokeWidth={2.2} />;
  }
};

/**
 * Large monochrome offline-safe inline SVG silhouette anchored cleanly in the background corner,
 * mirrored automatically between AR (RTL) and FR (LTR).
 */
export const SportPackWatermark: React.FC<{
  kind: SportPackKind;
  isAr: boolean;
  className?: string;
}> = ({ kind, isAr, className }) => {
  const positionClass = isAr
    ? 'left-[-14px] bottom-[-18px] -scale-x-100'
    : 'right-[-14px] bottom-[-18px]';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none absolute z-0 opacity-[0.07] [.dark_&]:opacity-[0.10]',
        positionClass,
        className
      )}
    >
      {kind === 'musculation' && (
        /* Oversized angled barbell / weight plate silhouette */
        <svg
          width="176"
          height="176"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g transform="rotate(-24 90 90)" fill="currentColor">
            <rect x="26" y="82" width="128" height="16" rx="8" />
            <rect x="34" y="42" width="22" height="96" rx="9" />
            <rect x="14" y="56" width="16" height="68" rx="7" />
            <rect x="124" y="42" width="22" height="96" rx="9" />
            <rect x="150" y="56" width="16" height="68" rx="7" />
          </g>
        </svg>
      )}

      {kind === 'martial_adults' && (
        /* Oversized karate/martial arts stance & flame-shield silhouette */
        <svg
          width="172"
          height="172"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M92 22C78 46 58 60 58 88C58 110 74 128 94 128C118 128 134 108 134 86C134 68 124 52 112 42C110 56 102 64 96 68C100 50 98 34 92 22Z"
            fill="currentColor"
          />
          {/* Stylized black-belt knot & diagonal tails */}
          <path
            d="M36 130C64 116 116 116 146 132L140 146C114 134 68 134 42 146L36 130Z"
            fill="currentColor"
          />
          <path d="M84 128L60 166L76 170L94 136L84 128Z" fill="currentColor" />
          <path d="M98 128L124 166L108 170L88 136L98 128Z" fill="currentColor" />
        </svg>
      )}

      {kind === 'martial_kids' && (
        /* Oversized stylized youth belt + star silhouette */
        <svg
          width="172"
          height="172"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M94 20L111 60L154 64L121 92L131 134L94 112L57 134L67 92L34 64L77 60L94 20Z"
            fill="currentColor"
          />
          <rect x="44" y="138" width="100" height="14" rx="7" fill="currentColor" />
          <circle cx="94" cy="145" r="11" fill="currentColor" />
        </svg>
      )}

      {kind === 'combo' && (
        /* Oversized dual-sport shield crest & crown silhouette */
        <svg
          width="174"
          height="174"
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M92 18L150 42V88C150 124 124 150 92 164C60 150 34 124 34 88V42L92 18Z"
            fill="currentColor"
          />
          <path
            d="M64 88L78 62L92 78L106 62L120 88L114 112H70L64 88Z"
            fill="var(--bg-surface)"
          />
        </svg>
      )}
    </div>
  );
};
