/**
 * Web Crypto envelope shared by the dashboard page and scripts/encrypt_dashboard.mjs.
 *
 *   PBKDF2-SHA256, 16-byte salt, AES-256-GCM, 12-byte IV, 128-bit tag.
 *   Ciphertext layout matches SubtleCrypto: ciphertext || tag, then base64.
 *
 * The password is UTF-8. Iterations live in the file so a later change still opens old data.
 */
export const ITERATIONS = 600000;
export const MIN_ITER = 100000;
export const MAX_ITER = 2000000;

export class DashboardCryptoError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
    this.name = "DashboardCryptoError";
  }
}

export function b64(bytes) {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

export function b64d(value) {
  if (typeof value !== "string" || !value) throw new DashboardCryptoError("BAD_ENVELOPE");
  let bin;
  try {
    bin = atob(value);
  } catch (e) {
    throw new DashboardCryptoError("BAD_ENVELOPE");
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function assertEnvelope(env) {
  if (!env || typeof env !== "object") throw new DashboardCryptoError("BAD_ENVELOPE");
  if (env.v !== 1 || env.alg !== "AES-GCM" || env.kdf !== "PBKDF2-SHA256") {
    throw new DashboardCryptoError("BAD_ENVELOPE");
  }
  const iter = env.iter;
  if (!Number.isInteger(iter) || iter < MIN_ITER || iter > MAX_ITER) {
    throw new DashboardCryptoError("BAD_ENVELOPE");
  }
  const salt = b64d(env.salt);
  const iv = b64d(env.iv);
  const ct = b64d(env.ct);
  if (salt.length !== 16 || iv.length !== 12 || ct.length < 17) {
    throw new DashboardCryptoError("BAD_ENVELOPE");
  }
  return { iter, salt, iv, ct };
}

async function deriveKey(password, salt, iterations, usages) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    usages
  );
}

export async function encryptString(password, plaintext) {
  if (!password) throw new DashboardCryptoError("BAD_PASSWORD");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS, ["encrypt"]);
  const raw = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: 128 },
    key,
    new TextEncoder().encode(plaintext)
  );
  return {
    v: 1,
    alg: "AES-GCM",
    kdf: "PBKDF2-SHA256",
    iter: ITERATIONS,
    salt: b64(salt),
    iv: b64(iv),
    ct: b64(new Uint8Array(raw)),
  };
}

export async function decryptString(password, envelope) {
  const { iter, salt, iv, ct } = assertEnvelope(envelope);
  if (!password) throw new DashboardCryptoError("BAD_PASSWORD");
  const key = await deriveKey(password, salt, iter, ["decrypt"]);
  try {
    const raw = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, tagLength: 128 },
      key,
      ct
    );
    return new TextDecoder().decode(raw);
  } catch (e) {
    throw new DashboardCryptoError("BAD_PASSWORD");
  }
}
