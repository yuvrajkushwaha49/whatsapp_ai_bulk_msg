import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const TAG_LENGTH = 16;

/**
 * Derive 32-byte encryption key safely from environment secret
 */
function getEncryptionKey() {
  const secret = process.env.OAUTH_ENCRYPTION_KEY || process.env.META_TOKEN_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CRITICAL: Encryption key (OAUTH_ENCRYPTION_KEY / META_TOKEN_ENCRYPTION_KEY / JWT_SECRET) must be configured in production.');
    }
    return crypto.createHash('sha256').update('dev_only_local_ephemeral_key_32bytes!').digest();
  }
  return crypto.createHash('sha256').update(String(secret)).digest();
}

/**
 * Encrypt access token at rest using AES-256-GCM
 * @param {string} text - Plaintext token
 * @returns {string} - Encrypted string formatted as iv:authTag:encryptedHex
 */
export function encryptToken(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypt access token
 * @param {string} cipherText - Encrypted string formatted as iv:authTag:encryptedHex
 * @returns {string} - Plaintext token
 */
export function decryptToken(cipherText) {
  if (!cipherText) return null;
  
  // If not encrypted (e.g. legacy plain text token), return as-is
  if (!cipherText.includes(':')) {
    return cipherText;
  }

  try {
    const [ivHex, authTagHex, encryptedHex] = cipherText.split(':');
    if (!ivHex || !authTagHex || !encryptedHex) return null;

    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const key = getEncryptionKey();

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    return null;
  }
}

const SENSITIVE_KEY_PATTERN = /(token|secret|password|api_?key|authorization|bearer|cookie|access_token|refresh_token|encrypted)/i;

/**
 * Deeply redact sensitive credentials before logging or returning telemetry
 */
export function redactSecrets(value, depth = 0) {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_GEMINI_KEY]')
      .replace(/EAA[0-9A-Za-z]{20,}/g, '[REDACTED_META_TOKEN]');
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSecrets(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export default {
  encryptToken,
  decryptToken,
  redactSecrets
};
