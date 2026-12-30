import { useEffect, useState } from 'react';
import { getSavedAccessKey } from '@/lib/d1-api';

export type WhatsappLang = 'ar' | 'fr' | 'both';
export type ThermalPaperSize = '80mm' | '58mm' | 'a4';

export interface GymSettings {
  phone: string;
  address: string;
  hours: string;
  footer_note: string;
  whatsapp_lang: WhatsappLang;
}

export const DEFAULT_GYM_SETTINGS: GymSettings = {
  phone: '',
  address: '',
  hours: '',
  footer_note: '',
  whatsapp_lang: 'ar',
};

const PAPER_SIZE_STORAGE_KEY = 'akhlij_default_paper_size';
const CACHE_STORAGE_KEY = 'akhlij_gym_settings_cache';

const listeners = new Set<(next: GymSettings) => void>();
let inMemorySettings: GymSettings | null = null;

function sanitizeSettings(raw?: Partial<GymSettings> | null): GymSettings {
  const wl = raw?.whatsapp_lang;
  const whatsapp_lang: WhatsappLang =
    wl === 'fr' || wl === 'both' || wl === 'ar' ? wl : 'ar';
  return {
    phone: typeof raw?.phone === 'string' ? raw.phone.trim() : '',
    address: typeof raw?.address === 'string' ? raw.address.trim() : '',
    hours: typeof raw?.hours === 'string' ? raw.hours.trim() : '',
    footer_note: typeof raw?.footer_note === 'string' ? raw.footer_note.trim() : '',
    whatsapp_lang,
  };
}

function readCachedSettings(): GymSettings {
  if (inMemorySettings) return inMemorySettings;
  if (typeof window === 'undefined') return DEFAULT_GYM_SETTINGS;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GymSettings>;
      inMemorySettings = sanitizeSettings(parsed);
      return inMemorySettings;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_GYM_SETTINGS;
}

function publishSettings(next: GymSettings): void {
  const clean = sanitizeSettings(next);
  inMemorySettings = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage errors
    }
  }
  for (const fn of listeners) {
    fn(clean);
  }
}

export function getSavedDefaultPaperSize(): ThermalPaperSize {
  if (typeof window === 'undefined') return '80mm';
  try {
    const raw = window.localStorage.getItem(PAPER_SIZE_STORAGE_KEY);
    if (raw === '58mm' || raw === 'a4' || raw === '80mm') return raw;
  } catch {
    // ignore storage errors
  }
  return '80mm';
}

export function saveDefaultPaperSize(size: ThermalPaperSize): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PAPER_SIZE_STORAGE_KEY, size);
  } catch {
    // ignore storage errors
  }
}

export async function fetchGymSettingsFromD1(): Promise<GymSettings> {
  const accessKey = getSavedAccessKey();
  const res = await fetch('/api/settings', {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(accessKey ? { 'x-access-key': accessKey } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; settings?: Partial<GymSettings> };
  const clean = sanitizeSettings(data.settings);
  publishSettings(clean);
  return clean;
}

export async function saveGymSettingsToD1(settings: GymSettings): Promise<GymSettings> {
  const accessKey = getSavedAccessKey();
  const payload = sanitizeSettings(settings);
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(accessKey ? { 'x-access-key': accessKey } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    settings?: Partial<GymSettings>;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  const clean = sanitizeSettings(data.settings ?? payload);
  publishSettings(clean);
  return clean;
}

/** Reactive hook giving every receipt & reminder immediate access to live D1 gym settings. */
export function useGymSettings(autoFetch = true): {
  settings: GymSettings;
  refreshSettings: () => Promise<void>;
} {
  const [settings, setSettings] = useState<GymSettings>(() => readCachedSettings());

  useEffect(() => {
    const handler = (next: GymSettings) => setSettings(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  const refreshSettings = async () => {
    try {
      const fresh = await fetchGymSettingsFromD1();
      setSettings(fresh);
    } catch {
      // Keep cached/default settings quietly if offline
    }
  };

  useEffect(() => {
    if (!autoFetch) return;
    if (!getSavedAccessKey()) return;
    void refreshSettings();
  }, [autoFetch]);

  return { settings, refreshSettings };
}
