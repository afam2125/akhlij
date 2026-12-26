import type { AutoLockMinutes, LocalAuthConfig, UserRole } from '@/types/gym';
import { SETTING_KEYS, db } from './db';

const LOCKOUT_STORAGE_KEY = 'akhlij_pin_lockout_v1';
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;
export const MIN_PIN_LENGTH = 4;
export const MAX_PIN_LENGTH = 6;

const RECOVERY_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/** Generate a human-friendly 8-character recovery code formatted like AKH-XXXX-XXXX. */
export function generateRecoveryCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return `AKH-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/** Salted SHA-256 hash using Web Crypto API (scoped to salt + purpose + value). */
export async function hashSecret(
  saltHex: string,
  purpose: 'gerant' | 'owner' | 'recovery',
  secret: string
): Promise<string> {
  if (!crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const normalized = purpose === 'recovery' ? normalizeRecoveryCode(secret) : secret;
  const payload = new TextEncoder().encode(`${saltHex}:${purpose}:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

export async function getLocalAuthConfig(): Promise<LocalAuthConfig | null> {
  const entry = await db.settings.get(SETTING_KEYS.LOCAL_AUTH);
  if (!entry || !entry.value || typeof entry.value !== 'object') return null;
  const raw = entry.value as Partial<LocalAuthConfig>;
  return {
    configured: Boolean(raw.configured),
    pilotSkipped: Boolean(raw.pilotSkipped),
    saltHex: typeof raw.saltHex === 'string' ? raw.saltHex : '',
    gerantHashHex: typeof raw.gerantHashHex === 'string' ? raw.gerantHashHex : '',
    ownerHashHex: typeof raw.ownerHashHex === 'string' ? raw.ownerHashHex : '',
    recoveryHashHex: typeof raw.recoveryHashHex === 'string' ? raw.recoveryHashHex : '',
    autoLockMinutes:
      raw.autoLockMinutes === 0 ||
      raw.autoLockMinutes === 5 ||
      raw.autoLockMinutes === 15 ||
      raw.autoLockMinutes === 30
        ? raw.autoLockMinutes
        : 15,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export async function saveNewPinConfig(
  gerantPin: string,
  ownerPin: string,
  autoLockMinutes: AutoLockMinutes = 15
): Promise<{ config: LocalAuthConfig; recoveryCode: string }> {
  const saltHex = generateSaltHex(16);
  const recoveryCode = generateRecoveryCode();
  const [gerantHashHex, ownerHashHex, recoveryHashHex] = await Promise.all([
    hashSecret(saltHex, 'gerant', gerantPin),
    hashSecret(saltHex, 'owner', ownerPin),
    hashSecret(saltHex, 'recovery', recoveryCode),
  ]);

  const config: LocalAuthConfig = {
    configured: true,
    pilotSkipped: false,
    saltHex,
    gerantHashHex,
    ownerHashHex,
    recoveryHashHex,
    autoLockMinutes,
    updatedAt: new Date().toISOString(),
  };

  await db.settings.put({ key: SETTING_KEYS.LOCAL_AUTH, value: config });
  clearFailedAttempts();
  return { config, recoveryCode };
}

export async function skipPinSetupForPilot(): Promise<LocalAuthConfig> {
  const config: LocalAuthConfig = {
    configured: false,
    pilotSkipped: true,
    saltHex: '',
    gerantHashHex: '',
    ownerHashHex: '',
    recoveryHashHex: '',
    autoLockMinutes: 15,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put({ key: SETTING_KEYS.LOCAL_AUTH, value: config });
  return config;
}

export async function verifyRolePin(
  config: LocalAuthConfig,
  role: UserRole,
  pin: string
): Promise<boolean> {
  if (!config.configured || !config.saltHex || !isValidPinFormat(pin)) return false;
  const expected = role === 'owner' ? config.ownerHashHex : config.gerantHashHex;
  if (!expected) return false;
  const actual = await hashSecret(config.saltHex, role, pin);
  return timingSafeEqualHex(actual, expected);
}

export async function verifyRecoveryCode(
  config: LocalAuthConfig,
  code: string
): Promise<boolean> {
  if (!config.configured || !config.saltHex || !config.recoveryHashHex) return false;
  if (normalizeRecoveryCode(code).length < 6) return false;
  const actual = await hashSecret(config.saltHex, 'recovery', code);
  return timingSafeEqualHex(actual, config.recoveryHashHex);
}

export async function updateRolePin(
  config: LocalAuthConfig,
  role: UserRole,
  newPin: string
): Promise<LocalAuthConfig> {
  if (!isValidPinFormat(newPin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const saltHex = config.saltHex || generateSaltHex(16);
  const newHash = await hashSecret(saltHex, role, newPin);
  const updated: LocalAuthConfig = {
    ...config,
    saltHex,
    gerantHashHex: role === 'gerant' ? newHash : config.gerantHashHex,
    ownerHashHex: role === 'owner' ? newHash : config.ownerHashHex,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put({ key: SETTING_KEYS.LOCAL_AUTH, value: updated });
  return updated;
}

export async function regenerateRecoveryCode(
  config: LocalAuthConfig
): Promise<{ config: LocalAuthConfig; recoveryCode: string }> {
  const recoveryCode = generateRecoveryCode();
  const saltHex = config.saltHex || generateSaltHex(16);
  const recoveryHashHex = await hashSecret(saltHex, 'recovery', recoveryCode);
  const updated: LocalAuthConfig = {
    ...config,
    saltHex,
    recoveryHashHex,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put({ key: SETTING_KEYS.LOCAL_AUTH, value: updated });
  return { config: updated, recoveryCode };
}

export async function updateAutoLockTimer(
  config: LocalAuthConfig,
  autoLockMinutes: AutoLockMinutes
): Promise<LocalAuthConfig> {
  const updated: LocalAuthConfig = {
    ...config,
    autoLockMinutes,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put({ key: SETTING_KEYS.LOCAL_AUTH, value: updated });
  return updated;
}

/** Reset ONLY the PIN configuration; NEVER touches members, payments, check-ins, expenses, or closeouts. */
export async function resetPinConfigOnly(): Promise<void> {
  await db.settings.delete(SETTING_KEYS.LOCAL_AUTH);
  clearFailedAttempts();
}

export interface LockoutState {
  failedCount: number;
  lockedUntilMs: number;
}

export function getLockoutState(): LockoutState {
  try {
    const raw = window.localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedCount: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    const failedCount = typeof parsed.failedCount === 'number' ? Math.max(0, parsed.failedCount) : 0;
    const lockedUntilMs =
      typeof parsed.lockedUntilMs === 'number' ? Math.max(0, parsed.lockedUntilMs) : 0;
    if (lockedUntilMs > 0 && Date.now() >= lockedUntilMs) {
      return { failedCount: 0, lockedUntilMs: 0 };
    }
    return { failedCount, lockedUntilMs };
  } catch {
    return { failedCount: 0, lockedUntilMs: 0 };
  }
}

export function recordFailedAttempt(): LockoutState {
  const prev = getLockoutState();
  const nextCount = prev.failedCount + 1;
  const next: LockoutState =
    nextCount >= MAX_FAILED_ATTEMPTS
      ? { failedCount: nextCount, lockedUntilMs: Date.now() + LOCKOUT_DURATION_MS }
      : { failedCount: nextCount, lockedUntilMs: 0 };
  try {
    window.localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearFailedAttempts(): void {
  try {
    window.localStorage.removeItem(LOCKOUT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
