import { getSavedOwnerPin } from './auth';

let inFlightPrompt: Promise<string | null> | null = null;
let resolvePending: ((pin: string | null) => void) | null = null;

/**
 * Shared mutex-locked Owner PIN prompter.
 * - Immediately returns the stored Owner PIN from localStorage (`akhlij_owner_pin`) if available.
 * - If a prompt is already open (e.g. concurrent /api/sync calls or React Strict Mode double effect),
 *   all callers await the exact same in-flight promise so the modal ONLY opens once.
 */
export function promptOwnerPin(openModal: () => void): Promise<string | null> {
  const saved = getSavedOwnerPin();
  if (saved) {
    return Promise.resolve(saved);
  }

  if (inFlightPrompt) {
    return inFlightPrompt;
  }

  inFlightPrompt = new Promise<string | null>((resolve) => {
    resolvePending = resolve;
    openModal();
  });

  return inFlightPrompt;
}

export function resolveOwnerPinPrompt(pin: string | null): void {
  const resolver = resolvePending;
  resolvePending = null;
  inFlightPrompt = null;
  if (resolver) {
    resolver(pin);
  }
}

export function isOwnerPinPromptActive(): boolean {
  return inFlightPrompt !== null;
}
