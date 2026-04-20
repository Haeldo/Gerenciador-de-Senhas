export async function deriveKey(password: string, saltHex: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits", "deriveKey"]
  );

  const saltBuffer = hexToBuffer(saltHex);

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBuffer,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    true, // Must be true to allow exportKey
    ["encrypt", "decrypt"]
  );
}

export async function hashKeyForAuth(key: CryptoKey): Promise<string> {
  const rawKey = await window.crypto.subtle.exportKey("raw", key);
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", rawKey);
  return bufferToHex(hashBuffer);
}

export async function encryptData(key: CryptoKey, data: string): Promise<{ ciphertext: string; iv: string }> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  
  const ciphertextBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    key,
    enc.encode(data)
  );

  return {
    ciphertext: bufferToHex(ciphertextBuffer),
    iv: bufferToHex(iv.buffer),
  };
}

export async function decryptData(key: CryptoKey, ciphertextHex: string, ivHex: string): Promise<string> {
  const ciphertextBuffer = hexToBuffer(ciphertextHex);
  const ivBuffer = hexToBuffer(ivHex);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ivBuffer },
    key,
    ciphertextBuffer
  );

  const dec = new TextDecoder();
  return dec.decode(decryptedBuffer);
}

export async function hashWithSalt(data: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const dataBuffer = enc.encode(data + saltHex);
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", dataBuffer);
  return bufferToHex(hashBuffer);
}

export function generateSalt(): string {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  return bufferToHex(salt.buffer);
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function bufferToHex(buffer: ArrayBuffer | Uint8Array): string {
  const view = new Uint8Array(buffer);
  return Array.from(view)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hexToBuffer(hex: string): ArrayBuffer {
  const view = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    view[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return view.buffer;
}
