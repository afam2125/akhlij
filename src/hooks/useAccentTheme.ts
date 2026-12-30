import { useCallback, useEffect, useState } from 'react';
import type { UserRole } from '@/types/gym';

export type AccentTheme = 'emerald' | 'cobalt' | 'teal' | 'gold';

export interface AccentThemeOption {
  key: AccentTheme;
  labelAr: string;
  labelFr: string;
  swatchHex: string;
}

export const ACCENT_THEME_OPTIONS: AccentThemeOption[] = [
  { key: 'emerald', labelAr: 'أخضر رياضي', labelFr: 'Émeraude', swatchHex: '#10B981' },
  { key: 'cobalt', labelAr: 'أزرق كوبالت', labelFr: 'Cobalt', swatchHex: '#2563EB' },
  { key: 'teal', labelAr: 'أخضر بترولي', labelFr: 'Teal', swatchHex: '#0D9488' },
  { key: 'gold', labelAr: 'ذهبي مصقول', labelFr: 'Or', swatchHex: '#D97706' },
];

const DEFAULT_ACCENT: AccentTheme = 'emerald';

export function getAccentStorageKey(role: UserRole | null): string {
  return role === 'owner' ? 'akhlij_accent_theme_owner' : 'akhlij_accent_theme_gerant';
}

function isAccentTheme(value: unknown): value is AccentTheme {
  return value === 'emerald' || value === 'cobalt' || value === 'teal' || value === 'gold';
}

function readSavedAccent(role: UserRole | null): AccentTheme {
  if (typeof window === 'undefined') return DEFAULT_ACCENT;
  try {
    const raw = window.localStorage.getItem(getAccentStorageKey(role));
    return isAccentTheme(raw) ? raw : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function useAccentTheme(role: UserRole | null) {
  const [accent, setAccentState] = useState<AccentTheme>(() => readSavedAccent(role));

  // Reload the role-specific theme when switching between Owner and Gérant on a shared device
  useEffect(() => {
    const saved = readSavedAccent(role);
    setAccentState(saved);
    document.documentElement.setAttribute('data-accent', saved);
  }, [role]);

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accent);
    try {
      window.localStorage.setItem(getAccentStorageKey(role), accent);
    } catch {
      // ignore storage errors
    }
  }, [accent, role]);

  const setAccent = useCallback(
    (next: AccentTheme) => {
      setAccentState(next);
      document.documentElement.setAttribute('data-accent', next);
      try {
        window.localStorage.setItem(getAccentStorageKey(role), next);
      } catch {
        // ignore storage errors
      }
    },
    [role]
  );

  return { accent, setAccent };
}
