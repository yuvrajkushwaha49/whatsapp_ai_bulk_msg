import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import logger from '../../utils/logger.js';

export const DEFAULT_SECURITY_SETTINGS = {
  minPasswordLength: 6,
  requireStrongPassword: false,
  sessionTimeoutHours: 24,
  maxFailedLoginAttempts: 5,
  lockoutDurationMinutes: 15,
  authRateLimitPerMinute: 30,
  enforceEmailVerification: false,
  allowSelfSignup: true,
  allowClientImpersonation: true,
  requireWebhookSignature: false,
  adminIpAllowlist: '',
  tokenVersion: 1
};

// In-memory trackers for failed logins & IP rate limiting
const failedLoginTracker = new Map(); // key: `${email}::${ip}` -> { count, firstFailedAt, lockedUntil }
const rateLimitTracker = new Map(); // key: ip -> { count, windowStart }
let recentFailedLoginsCount = 0;

export async function getSecurityPolicy() {
  let stored = {};
  if (isUsingFallback()) {
    const store = getMemoryStore();
    stored = store.platform_settings?.security || {};
  } else {
    try {
      const rows = await executeQuery('SELECT settings_json FROM platform_settings WHERE id = 1 LIMIT 1');
      if (rows?.[0]?.settings_json) {
        const parsed = typeof rows[0].settings_json === 'string'
          ? JSON.parse(rows[0].settings_json)
          : rows[0].settings_json;
        stored = parsed?.security || {};
      }
    } catch (_) {}
  }

  return {
    ...DEFAULT_SECURITY_SETTINGS,
    ...stored,
    minPasswordLength: Math.max(6, Math.min(32, Number(stored.minPasswordLength ?? DEFAULT_SECURITY_SETTINGS.minPasswordLength))),
    sessionTimeoutHours: Math.max(1, Math.min(720, Number(stored.sessionTimeoutHours ?? DEFAULT_SECURITY_SETTINGS.sessionTimeoutHours))),
    maxFailedLoginAttempts: Math.max(0, Math.min(50, Number(stored.maxFailedLoginAttempts ?? DEFAULT_SECURITY_SETTINGS.maxFailedLoginAttempts))),
    lockoutDurationMinutes: Math.max(1, Math.min(1440, Number(stored.lockoutDurationMinutes ?? DEFAULT_SECURITY_SETTINGS.lockoutDurationMinutes))),
    authRateLimitPerMinute: Math.max(0, Math.min(500, Number(stored.authRateLimitPerMinute ?? DEFAULT_SECURITY_SETTINGS.authRateLimitPerMinute))),
    tokenVersion: Math.max(1, Number(stored.tokenVersion ?? DEFAULT_SECURITY_SETTINGS.tokenVersion))
  };
}

export function validatePasswordAgainstPolicy(password, policy) {
  const pwd = String(password || '');
  const minLen = Number(policy?.minPasswordLength || 6);
  if (pwd.length < minLen) {
    const err = new Error(`Password must be at least ${minLen} characters long.`);
    err.statusCode = 400;
    err.code = 'WEAK_PASSWORD';
    throw err;
  }

  if (policy?.requireStrongPassword) {
    const hasUpper = /[A-Z]/.test(pwd);
    const hasNumber = /[0-9]/.test(pwd);
    const hasSpecial = /[^A-Za-z0-9]/.test(pwd);
    if (!hasUpper || !hasNumber || !hasSpecial) {
      const err = new Error(
        'Password must contain at least one uppercase letter, one number, and one special character.'
      );
      err.statusCode = 400;
      err.code = 'WEAK_PASSWORD';
      throw err;
    }
  }
}

export function checkLoginLockout(email, ip = 'unknown', policy = DEFAULT_SECURITY_SETTINGS) {
  const maxAttempts = Number(policy?.maxFailedLoginAttempts || 0);
  if (maxAttempts <= 0) return;

  const key = `${String(email || '').toLowerCase()}::${ip}`;
  const entry = failedLoginTracker.get(key);
  if (!entry) return;

  const now = Date.now();
  if (entry.lockedUntil && entry.lockedUntil > now) {
    const minsLeft = Math.max(1, Math.ceil((entry.lockedUntil - now) / 60000));
    const err = new Error(
      `Too many failed login attempts. Account is temporarily locked for ${minsLeft} minute(s).`
    );
    err.statusCode = 429;
    err.code = 'ACCOUNT_LOCKED';
    throw err;
  }

  if (entry.lockedUntil && entry.lockedUntil <= now) {
    failedLoginTracker.delete(key);
  }
}

export function recordFailedLogin(email, ip = 'unknown', policy = DEFAULT_SECURITY_SETTINGS) {
  recentFailedLoginsCount += 1;
  const maxAttempts = Number(policy?.maxFailedLoginAttempts || 0);
  if (maxAttempts <= 0) return;

  const lockMinutes = Number(policy?.lockoutDurationMinutes || 15);
  const key = `${String(email || '').toLowerCase()}::${ip}`;
  const now = Date.now();
  const entry = failedLoginTracker.get(key) || { count: 0, firstFailedAt: now, lockedUntil: null };
  entry.count += 1;

  if (entry.count >= maxAttempts) {
    entry.lockedUntil = now + lockMinutes * 60000;
    logger.warn(`[Security] Locked login for ${email} (${ip}) for ${lockMinutes}m after ${entry.count} failed attempts.`);
  }

  failedLoginTracker.set(key, entry);
}

export function clearFailedLogins(email, ip = 'unknown') {
  const key = `${String(email || '').toLowerCase()}::${ip}`;
  failedLoginTracker.delete(key);
}

export function clearAllSecurityTrackers() {
  failedLoginTracker.clear();
  rateLimitTracker.clear();
  recentFailedLoginsCount = 0;
}

export async function authRateLimiter(req, res, next) {
  try {
    const policy = await getSecurityPolicy();
    const limit = Number(policy.authRateLimitPerMinute || 0);
    if (limit <= 0) return next();

    const ip = String(req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0].trim();
    const now = Date.now();
    const entry = rateLimitTracker.get(ip);

    if (!entry || now - entry.windowStart >= 60000) {
      rateLimitTracker.set(ip, { count: 1, windowStart: now });
      return next();
    }

    entry.count += 1;
    if (entry.count > limit) {
      return res.status(429).json({
        success: false,
        error: {
          message: 'Too many authentication requests. Please try again in a minute.',
          code: 'RATE_LIMIT_EXCEEDED'
        }
      });
    }
    return next();
  } catch (_) {
    return next();
  }
}

function normalizeIp(rawIp) {
  const ip = String(rawIp || '').split(',')[0].trim();
  if (ip === '::1' || ip === '::ffff:127.0.0.1') return '127.0.0.1';
  return ip.replace(/^::ffff:/, '');
}

export async function enforceAdminIpAllowlist(req, res, next) {
  try {
    const policy = await getSecurityPolicy();
    const rawAllowlist = String(policy.adminIpAllowlist || '').trim();
    if (!rawAllowlist) return next();

    const allowedIps = rawAllowlist
      .split(',')
      .map((s) => normalizeIp(s))
      .filter(Boolean);
    if (allowedIps.length === 0) return next();

    const clientIp = normalizeIp(req.headers['x-forwarded-for'] || req.ip);
    if (!allowedIps.includes(clientIp)) {
      logger.warn(`[Security] Blocked SuperAdmin access from non-allowlisted IP: ${clientIp}`);
      return res.status(403).json({
        success: false,
        error: {
          message: `Access denied: IP (${clientIp}) is not in the SuperAdmin allowlist.`,
          code: 'IP_NOT_ALLOWED'
        }
      });
    }
    return next();
  } catch (_) {
    return next();
  }
}

export async function forceLogoutAllSessions() {
  const policy = await getSecurityPolicy();
  const nextTokenVersion = Number(policy.tokenVersion || 1) + 1;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    store.platform_settings = store.platform_settings || {};
    store.platform_settings.security = {
      ...(store.platform_settings.security || {}),
      tokenVersion: nextTokenVersion
    };
    store.user_sessions = [];
    saveMemoryStore();
  } else {
    let existingJson = {};
    try {
      const rows = await executeQuery('SELECT settings_json FROM platform_settings WHERE id = 1 LIMIT 1');
      if (rows?.[0]?.settings_json) {
        existingJson = typeof rows[0].settings_json === 'string'
          ? JSON.parse(rows[0].settings_json)
          : rows[0].settings_json;
      }
    } catch (_) {}

    const nextJson = {
      ...existingJson,
      security: {
        ...(existingJson.security || {}),
        tokenVersion: nextTokenVersion
      }
    };

    await executeQuery(
      `INSERT INTO platform_settings (id, settings_json) VALUES (1, ?)
       ON DUPLICATE KEY UPDATE settings_json = VALUES(settings_json)`,
      [JSON.stringify(nextJson)]
    );
    await executeQuery('DELETE FROM user_sessions').catch(() => {});
  }

  logger.info(`[Security] Force-logged out all active sessions (tokenVersion=${nextTokenVersion})`);
  return { tokenVersion: nextTokenVersion };
}

export async function getSecurityOverview() {
  const policy = await getSecurityPolicy();
  const jwtSecret = process.env.JWT_SECRET || '';
  const isCustomJwt = Boolean(jwtSecret && !jwtSecret.startsWith('dev_jwt_secret_') && jwtSecret.length >= 24);
  const encKey = process.env.ENCRYPTION_KEY || process.env.APP_KEY || '';
  const isCustomEnc = Boolean(encKey && encKey.length >= 16);

  const now = Date.now();
  let activeLockouts = 0;
  for (const entry of failedLoginTracker.values()) {
    if (entry.lockedUntil && entry.lockedUntil > now) activeLockouts += 1;
  }

  return {
    policy,
    health: {
      jwtSecretStrength: isCustomJwt ? 'Strong (Custom)' : 'Default / Dev Secret',
      jwtSecretHealthy: isCustomJwt,
      encryptionKeyStatus: isCustomEnc ? 'Configured' : 'Default Fallback',
      encryptionKeyHealthy: isCustomEnc,
      corsMode: 'Whitelist Enabled',
      recentFailedLogins: recentFailedLoginsCount,
      activeLockouts,
      tokenVersion: policy.tokenVersion
    }
  };
}

export default {
  DEFAULT_SECURITY_SETTINGS,
  getSecurityPolicy,
  validatePasswordAgainstPolicy,
  checkLoginLockout,
  recordFailedLogin,
  clearFailedLogins,
  clearAllSecurityTrackers,
  authRateLimiter,
  enforceAdminIpAllowlist,
  forceLogoutAllSessions,
  getSecurityOverview
};
