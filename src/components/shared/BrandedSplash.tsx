import React, { useEffect, useState } from 'react';
import { GYM_NAMES, LOGO_SRC } from '@/config/gym';
import { cn } from '@/lib/utils';

const SPLASH_SESSION_KEY = 'akhlij_splash_seen';

/**
 * Lightweight 1-second obsidian branded boot splash overlay.
 * Gated via sessionStorage so it only appears on initial app boot per session
 * and never replays on tab switches or refreshes during a shift.
 * Tap anywhere to dismiss immediately.
 */
export const BrandedSplash: React.FC = () => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>(() => {
    if (typeof window === 'undefined') return 'hidden';
    try {
      return window.sessionStorage.getItem(SPLASH_SESSION_KEY) ? 'hidden' : 'visible';
    } catch {
      return 'hidden';
    }
  });

  useEffect(() => {
    if (phase === 'hidden') return;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }

    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, 820);

    const hideTimer = window.setTimeout(() => {
      setPhase('hidden');
    }, 1050);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (phase === 'hidden') return null;

  return (
    <div
      role="status"
      aria-label={GYM_NAMES.fr}
      onClick={() => setPhase('hidden')}
      className={cn(
        'no-print fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0B0E14] px-6 select-none cursor-pointer transition-opacity duration-200',
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      <div className="relative flex flex-col items-center gap-4 animate-splash-crest">
        <div
          aria-hidden="true"
          className="absolute -inset-6 rounded-full bg-[#D4AF37]/16 blur-2xl pointer-events-none"
        />
        <div className="relative h-32 w-32 sm:h-36 sm:w-36 rounded-3xl border-2 border-[#D4AF37]/70 bg-[#12153B] p-1.5 shadow-[0_0_48px_rgba(212,175,55,0.28)] overflow-hidden">
          <img
            src={LOGO_SRC}
            alt={GYM_NAMES.fr}
            loading="eager"
            referrerPolicy="no-referrer"
            className="h-full w-full rounded-2xl object-contain"
          />
        </div>
        <div className="relative text-center space-y-1">
          <p
            dir="ltr"
            className="text-lg font-black tracking-tight text-white"
          >
            {GYM_NAMES.fr}
          </p>
          <p
            dir="rtl"
            className="text-sm font-extrabold text-[#D4AF37]"
          >
            {GYM_NAMES.ar}
          </p>
        </div>
      </div>
    </div>
  );
};
