import React from 'react';
import type { BadgeColor } from '@/types/gym';
import { BADGE_COLOR_STYLES } from '@/lib/business-logic';
import { cn, getInitials } from '@/lib/utils';

interface MemberAvatarProps {
  name: string;
  photoBase64?: string;
  colorBadge?: BadgeColor;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  name,
  photoBase64,
  colorBadge = 'emerald',
  size = 'md',
  className,
}) => {
  const sizeClass = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-14 w-14 text-base',
  }[size];

  if (photoBase64) {
    return (
      <img
        src={photoBase64}
        alt={name}
        referrerPolicy="no-referrer"
        className={cn(
          'rounded-xl object-cover border border-[var(--border-strong)] shrink-0 bg-[var(--bg-surface-2)] shadow-xs',
          sizeClass,
          className
        )}
      />
    );
  }

  const palette = BADGE_COLOR_STYLES[colorBadge] ?? BADGE_COLOR_STYLES.emerald;

  return (
    <div
      className={cn(
        'rounded-xl flex items-center justify-center font-bold border shrink-0 select-none',
        palette.bg,
        palette.text,
        palette.border,
        sizeClass,
        className
      )}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
};
