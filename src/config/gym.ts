/**
 * Centralized single-gym identity configuration for Salle de sport Akhlij.
 * Public-facing only — never place the owner's personal name here.
 */

export const LOGO_SRC = '/akhlij-crest-v2.png';

export const PALETTE = {
  navy: '#12153B',
  gold: '#D4AF37',
  obsidian: '#0B0E14',
} as const;

export const WHATSAPP_URL = 'https://wa.me/212658426695';
export const INSTAGRAM_HANDLE = '@Akhlij_ourika_Gym';
export const INSTAGRAM_URL = 'https://instagram.com/Akhlij_ourika_Gym';

export const GYM_COLORS = {
  ...PALETTE,
  goldSoft: '#F5DC7F',
} as const;

export const GYM_NAMES = {
  fr: 'Salle de sport Akhlij',
  ar: 'قاعة الرياضة أخليج',
  short: 'Akhlij Gym',
} as const;

export const GYM_CONTACT = {
  whatsappDisplay: '+212 658 426 695',
  whatsappDigits: '212658426695',
  whatsappUrl: WHATSAPP_URL,
  instagramHandle: INSTAGRAM_HANDLE,
  instagramUrl: INSTAGRAM_URL,
} as const;

export const GYM_CONFIG = {
  logoSrc: LOGO_SRC,
  palette: PALETTE,
  colors: GYM_COLORS,
  names: GYM_NAMES,
  contact: GYM_CONTACT,
} as const;
