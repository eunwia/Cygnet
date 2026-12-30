export interface EncryptedPayload {
  __encrypted: true;
  v: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 210_000;

export function isEncryptedPayload(val: unknown): val is EncryptedPayload {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const obj = val as Record<string, unknown>;
  return (
    obj.__encrypted === true &&
    obj.v === 1 &&
    typeof obj.salt === "string" &&
    typeof obj.iv === "string" &&
    typeof obj.ciphertext === "string"
  );
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deriveEncryptionKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptWithKey(
  blocks: unknown[],
  key: CryptoKey,
  saltBase64: string
): Promise<EncryptedPayload> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  window.crypto.getRandomValues(iv);

  const enc = new TextEncoder();
  const plaintext = enc.encode(JSON.stringify(blocks));
  const encrypted = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  return {
    __encrypted: true,
    v: 1,
    salt: saltBase64,
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };
}

export async function createEncryptedSession(
  blocks: unknown[],
  passphrase: string
): Promise<{ payload: EncryptedPayload; key: CryptoKey; salt: string }> {
  const saltBytes = new Uint8Array(new ArrayBuffer(16));
  window.crypto.getRandomValues(saltBytes);
  const salt = toBase64(saltBytes);
  const key = await deriveEncryptionKey(passphrase, saltBytes);
  const payload = await encryptWithKey(blocks, key, salt);
  return { payload, key, salt };
}

export async function unlockEncryptedPayload(
  payload: EncryptedPayload,
  passphrase: string
): Promise<{ blocks: unknown[]; key: CryptoKey; salt: string }> {
  const saltBytes = fromBase64(payload.salt);
  const ivBytes = fromBase64(payload.iv);
  const cipherBytes = fromBase64(payload.ciphertext);
  const key = await deriveEncryptionKey(passphrase, saltBytes);

  const decrypted = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ivBytes },
    key,
    cipherBytes
  );

  const dec = new TextDecoder();
  const parsed = JSON.parse(dec.decode(decrypted)) as unknown;
  return {
    blocks: Array.isArray(parsed) ? parsed : [],
    key,
    salt: payload.salt,
  };
}
