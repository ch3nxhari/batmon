import { database } from './database';

// Codes are short enough to retype from the Android screen, so avoid
// look-alike characters (0/O, 1/I/L) that are easy to mistype.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

/** How long a freshly issued pairing code stays valid. */
export const PAIRING_TTL_MS = 10 * 60 * 1000;

export function normalizePairingCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]/g, '');
}

export function generatePairingCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }
  return code;
}

/**
 * Issues a single-use code for a device, replacing any earlier code so only
 * the most recently displayed one can be redeemed.
 */
export async function issuePairingCode(deviceId: string): Promise<{ code: string; expiresAt: number }> {
  const expiresAt = Date.now() + PAIRING_TTL_MS;
  await database.deleteExpiredPairingCodes(Date.now());
  await database.deletePairingCodesForDevice(deviceId);

  // Retry on the (astronomically unlikely) chance of a primary-key collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generatePairingCode();
    try {
      await database.createPairingCode(code, deviceId, expiresAt);
      return { code, expiresAt };
    } catch {
      continue;
    }
  }
  throw new Error('Could not allocate a pairing code');
}
