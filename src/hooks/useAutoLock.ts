import { useEffect, useRef } from 'react';
import type { AutoLockMinutes } from '@/types/gym';

/**
 * Tracks front-desk user activity and triggers `onLock` after the configured
 * inactivity interval. Disabled when `enabled` is false or `minutes === 0`.
 */
export function useAutoLock(
  enabled: boolean,
  minutes: AutoLockMinutes,
  onLock: () => void
): void {
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;

  useEffect(() => {
    if (!enabled || minutes <= 0) return;

    const timeoutMs = minutes * 60_000;
    let timerId: number | null = null;

    const resetTimer = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        onLockRef.current();
      }, timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];

    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [enabled, minutes]);
}
