/**
 * Centralized single-gym identity configuration for Salle de sport Akhlij.
 * Public-facing only — never place the owner's personal name here.
 */

export const LOGO_SRC = '/akhlij-logo.png';

export const GYM_COLORS = {
  navy: '#12153B',
  gold: '#D4AF37',
  goldSoft: '#F5DC7F',
  obsidian: '#0B0E14',
} as const;

export const GYM_NAMES = {
  fr: 'Salle de sport Akhlij',
  ar: 'قاعة الرياضة أخليج',
  short: 'Akhlij Gym',
} as const;

export const GYM_CONTACT = {
  whatsappDisplay: '+212 658 426 695',
  whatsappDigits: '212658426695',
  whatsappUrl: 'https://wa.me/212658426695',
  instagramHandle: '@Akhlij_ourika_Gym',
  instagramUrl: 'https://instagram.com/Akhlij_ourika_Gym',
} as const;

export const GYM_CONFIG = {
  logoSrc: LOGO_SRC,
  colors: GYM_COLORS,
  names: GYM_NAMES,
  contact: GYM_CONTACT,
} as const;
