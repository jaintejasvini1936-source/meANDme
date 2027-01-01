/**
 * Client-Side Diary Encryption Engine (Web Crypto API)
 *
 * Architecture:
 * - Random 256-bit Data Encryption Key (DEK) encrypts every diary entry and attachment
 *   using AES-256-GCM with a fresh cryptographically random 12-byte IV per write.
 * - The DEK is never stored in plaintext. It is wrapped TWICE using separate AES-256-GCM
 *   Key Encryption Keys (KEKs) derived via PBKDF2-HMAC-SHA256 (310,000 iterations):
 *     1. PIN wrapper (derived from user PIN + unique random 16-byte pinSalt)
 *     2. Recovery wrapper (derived from cryptographically random Recovery Key + unique 16-byte recoverySalt)
 * - Plaintext PINs, Recovery Keys, DEKs, diary text, and attachment bytes are NEVER uploaded to Firestore.
 * - Sensitive Uint8Array buffers are overwritten with zeros inside finally blocks.
 */

import type { DiaryAttachmentPayload, DiaryEntryPayload } from '../types/diary';

export const VAULT_VERSION = 1;
export const PBKDF2_ITERATIONS = 310_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const DEK_BYTES = 32; // 256-bit AES-GCM key

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Unambiguous Base32 alphabet for human-readable recovery keys
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function wipeBytes(bytes: Uint8Array | null | undefined): void {
  if (bytes) bytes.fill(0);
}

export function normalizeRecoveryKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z2-9]/g, '');
}

export function formatRecoveryKey(normalized: string): string {
  const groups: string[] = [];
  for (let i = 0; i < normalized.length; i += 4) {
    groups.push(normalized.slice(i, i + 4));
  }
  return groups.join('-');
}

/**
 * Generates a 32-character Base32 Recovery Key (~160 bits of cryptographic entropy).
 */
export function generateRecoveryKey(): string {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  let chars = '';
  for (let i = 0; i < raw.length; i++) {
    chars += RECOVERY_ALPHABET[raw[i] % RECOVERY_ALPHABET.length];
  }
  wipeBytes(raw);
  return formatRecoveryKey(chars);
}

export function validatePinFormat(pin: string): string | null {
  const trimmed = pin.trim();
  if (!/^\d{4,12}$/.test(trimmed)) {
    return 'PIN must be 4 to 12 digits.';
  }
  return null;
}

async function deriveKekFromSecret(
  secret: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const secretBytes = textEncoder.encode(secret);
  try {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      toArrayBuffer(secretBytes),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: toArrayBuffer(salt),
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  } finally {
    wipeBytes(secretBytes);
  }
}

async function importDek(rawDek: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawDek),
    { name: 'AES-GCM', length: 256 },
    false, // Non-extractable once active in the unlocked session!
    ['encrypt', 'decrypt']
  );
}

async function wrapDekWithSecret(
  rawDek: Uint8Array,
  secret: string,
  iterations: number
): Promise<{ salt: string; wrapIv: string; wrappedDek: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const wrapIv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const kek = await deriveKekFromSecret(secret, salt, iterations);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(wrapIv) },
    kek,
    toArrayBuffer(rawDek)
  );
  return {
    salt: bytesToBase64(salt),
    wrapIv: bytesToBase64(wrapIv),
    wrappedDek: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

async function unwrapDekWithSecret(
  secret: string,
  saltB64: string,
  wrapIvB64: string,
  wrappedDekB64: string,
  iterations: number
): Promise<Uint8Array> {
  const salt = base64ToBytes(saltB64);
  const wrapIv = base64ToBytes(wrapIvB64);
  const wrapped = base64ToBytes(wrappedDekB64);
  const kek = await deriveKekFromSecret(secret, salt, iterations);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(wrapIv) },
    kek,
    toArrayBuffer(wrapped)
  );
  return new Uint8Array(plainBuf);
}

export interface NewVaultSetupBundle {
  version: number;
  kdfIterations: number;
  pinSalt: string;
  pinWrapIv: string;
  pinWrappedDek: string;
  recoverySalt: string;
  recoveryWrapIv: string;
  recoveryWrappedDek: string;
  recoveryKeyDisplay: string;
  dekKey: CryptoKey;
}

/**
 * Creates a brand-new encrypted diary vault with a random 256-bit DEK wrapped by both
 * the user's chosen PIN and a freshly generated Recovery Key.
 */
export async function createNewVault(pin: string): Promise<NewVaultSetupBundle> {
  const pinErr = validatePinFormat(pin);
  if (pinErr) throw new Error(pinErr);

  const rawDek = crypto.getRandomValues(new Uint8Array(DEK_BYTES));
  const recoveryKeyDisplay = generateRecoveryKey();
  const normalizedRecovery = normalizeRecoveryKey(recoveryKeyDisplay);

  try {
    const [pinWrap, recoveryWrap, dekKey] = await Promise.all([
      wrapDekWithSecret(rawDek, pin.trim(), PBKDF2_ITERATIONS),
      wrapDekWithSecret(rawDek, normalizedRecovery, PBKDF2_ITERATIONS),
      importDek(rawDek),
    ]);

    return {
      version: VAULT_VERSION,
      kdfIterations: PBKDF2_ITERATIONS,
      pinSalt: pinWrap.salt,
      pinWrapIv: pinWrap.wrapIv,
      pinWrappedDek: pinWrap.wrappedDek,
      recoverySalt: recoveryWrap.salt,
      recoveryWrapIv: recoveryWrap.wrapIv,
      recoveryWrappedDek: recoveryWrap.wrappedDek,
      recoveryKeyDisplay,
      dekKey,
    };
  } finally {
    wipeBytes(rawDek);
  }
}

export interface VaultWrapFields {
  kdfIterations: number;
  pinSalt: string;
  pinWrapIv: string;
  pinWrappedDek: string;
  recoverySalt: string;
  recoveryWrapIv: string;
  recoveryWrappedDek: string;
}

/**
 * Unlocks the diary vault by deriving the PIN KEK and decrypting the DEK.
 * Throws if the PIN is incorrect (AES-GCM authentication failure).
 */
export async function unlockVaultWithPin(
  pin: string,
  meta: VaultWrapFields
): Promise<CryptoKey> {
  let rawDek: Uint8Array | null = null;
  try {
    rawDek = await unwrapDekWithSecret(
      pin.trim(),
      meta.pinSalt,
      meta.pinWrapIv,
      meta.pinWrappedDek,
      meta.kdfIterations
    );
    return await importDek(rawDek);
  } catch {
    throw new Error('Incorrect PIN. Please try again.');
  } finally {
    wipeBytes(rawDek);
  }
}

/**
 * Re-wraps the DEK with a new PIN after verifying the current PIN.
 * Existing entries and attachments stay intact because the underlying DEK does not change.
 */
export async function rewrapPinWithCurrentPin(
  currentPin: string,
  newPin: string,
  meta: VaultWrapFields
): Promise<{
  kdfIterations: number;
  pinSalt: string;
  pinWrapIv: string;
  pinWrappedDek: string;
}> {
  const newErr = validatePinFormat(newPin);
  if (newErr) throw new Error(newErr);

  let rawDek: Uint8Array | null = null;
  try {
    try {
      rawDek = await unwrapDekWithSecret(
        currentPin.trim(),
        meta.pinSalt,
        meta.pinWrapIv,
        meta.pinWrappedDek,
        meta.kdfIterations
      );
    } catch {
      throw new Error('Current PIN is incorrect.');
    }
    const nextWrap = await wrapDekWithSecret(rawDek, newPin.trim(), PBKDF2_ITERATIONS);
    return {
      kdfIterations: PBKDF2_ITERATIONS,
      pinSalt: nextWrap.salt,
      pinWrapIv: nextWrap.wrapIv,
      pinWrappedDek: nextWrap.wrappedDek,
    };
  } finally {
    wipeBytes(rawDek);
  }
}

/**
 * Recovers vault access using the user's offline Recovery Key, sets a new PIN,
 * and optionally rotates the Recovery Key at the same time.
 */
export async function recoverVaultAndResetPin(
  recoveryKeyInput: string,
  newPin: string,
  meta: VaultWrapFields,
  rotateRecoveryKey = false
): Promise<{
  kdfIterations: number;
  pinSalt: string;
  pinWrapIv: string;
  pinWrappedDek: string;
  recoverySalt?: string;
  recoveryWrapIv?: string;
  recoveryWrappedDek?: string;
  newRecoveryKeyDisplay?: string;
  dekKey: CryptoKey;
}> {
  const pinErr = validatePinFormat(newPin);
  if (pinErr) throw new Error(pinErr);

  const normalized = normalizeRecoveryKey(recoveryKeyInput);
  if (normalized.length < 24) {
    throw new Error('Recovery key format appears incomplete.');
  }

  let rawDek: Uint8Array | null = null;
  try {
    try {
      rawDek = await unwrapDekWithSecret(
        normalized,
        meta.recoverySalt,
        meta.recoveryWrapIv,
        meta.recoveryWrappedDek,
        meta.kdfIterations
      );
    } catch {
      throw new Error('Recovery key did not match this diary vault.');
    }

    const nextPinWrap = await wrapDekWithSecret(rawDek, newPin.trim(), PBKDF2_ITERATIONS);
    const dekKey = await importDek(rawDek);

    if (rotateRecoveryKey) {
      const nextRecoveryDisplay = generateRecoveryKey();
      const nextRecoveryWrap = await wrapDekWithSecret(
        rawDek,
        normalizeRecoveryKey(nextRecoveryDisplay),
        PBKDF2_ITERATIONS
      );
      return {
        kdfIterations: PBKDF2_ITERATIONS,
        pinSalt: nextPinWrap.salt,
        pinWrapIv: nextPinWrap.wrapIv,
        pinWrappedDek: nextPinWrap.wrappedDek,
        recoverySalt: nextRecoveryWrap.salt,
        recoveryWrapIv: nextRecoveryWrap.wrapIv,
        recoveryWrappedDek: nextRecoveryWrap.wrappedDek,
        newRecoveryKeyDisplay: nextRecoveryDisplay,
        dekKey,
      };
    }

    return {
      kdfIterations: PBKDF2_ITERATIONS,
      pinSalt: nextPinWrap.salt,
      pinWrapIv: nextPinWrap.wrapIv,
      pinWrappedDek: nextPinWrap.wrappedDek,
      dekKey,
    };
  } finally {
    wipeBytes(rawDek);
  }
}

async function encryptJsonPayload(
  dekKey: CryptoKey,
  payload: unknown
): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const plainBytes = textEncoder.encode(JSON.stringify(payload));
  try {
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      dekKey,
      toArrayBuffer(plainBytes)
    );
    return {
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    };
  } finally {
    wipeBytes(plainBytes);
  }
}

async function decryptJsonPayload<T>(
  dekKey: CryptoKey,
  ivB64: string,
  ciphertextB64: string
): Promise<T> {
  const iv = base64ToBytes(ivB64);
  const cipher = base64ToBytes(ciphertextB64);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    dekKey,
    toArrayBuffer(cipher)
  );
  const plainBytes = new Uint8Array(plainBuf);
  try {
    return JSON.parse(textDecoder.decode(plainBytes)) as T;
  } finally {
    wipeBytes(plainBytes);
  }
}

export function encryptDiaryEntry(
  dekKey: CryptoKey,
  payload: DiaryEntryPayload
): Promise<{ iv: string; ciphertext: string }> {
  return encryptJsonPayload(dekKey, payload);
}

export function decryptDiaryEntry(
  dekKey: CryptoKey,
  iv: string,
  ciphertext: string
): Promise<DiaryEntryPayload> {
  return decryptJsonPayload<DiaryEntryPayload>(dekKey, iv, ciphertext);
}

export function encryptDiaryAttachment(
  dekKey: CryptoKey,
  payload: DiaryAttachmentPayload
): Promise<{ iv: string; ciphertext: string }> {
  return encryptJsonPayload(dekKey, payload);
}

export function decryptDiaryAttachment(
  dekKey: CryptoKey,
  iv: string,
  ciphertext: string
): Promise<DiaryAttachmentPayload> {
  return decryptJsonPayload<DiaryAttachmentPayload>(dekKey, iv, ciphertext);
}
