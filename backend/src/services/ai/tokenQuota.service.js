import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import logger from '../../utils/logger.js';

// Multiplier applied to raw AI model tokens when deducting from user Daily/Weekly quota (1000 AI tokens -> 1800 user tokens)
export const USER_TOKEN_MULTIPLIER = Number(process.env.AI_USER_TOKEN_MULTIPLIER || 1.8);

let schemaEnsured = false;

export async function ensureTokenQuotaSchema() {
  if (schemaEnsured || isUsingFallback()) return;
  try {
    const colDaily = await executeQuery("SHOW COLUMNS FROM users LIKE 'daily_token_limit'");
    if (!colDaily || colDaily.length === 0) {
      await executeQuery('ALTER TABLE users ADD COLUMN daily_token_limit INT UNSIGNED NULL');
    }
    const colWeekly = await executeQuery("SHOW COLUMNS FROM users LIKE 'weekly_token_limit'");
    if (!colWeekly || colWeekly.length === 0) {
      await executeQuery('ALTER TABLE users ADD COLUMN weekly_token_limit INT UNSIGNED NULL');
    }
    await executeQuery(`CREATE TABLE IF NOT EXISTS user_token_usage (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      business_id BIGINT UNSIGNED NULL,
      source VARCHAR(40) NOT NULL DEFAULT 'ai_support',
      input_tokens INT UNSIGNED NOT NULL DEFAULT 0,
      output_tokens INT UNSIGNED NOT NULL DEFAULT 0,
      total_tokens INT UNSIGNED NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_utu_user_date (user_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    schemaEnsured = true;
  } catch (err) {
    logger.warn('[TokenQuota] Schema auto-ensure warning:', err.message);
  }
}

function normalizeLimit(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) {
    const err = new Error('Token limit must be a non-negative integer or blank for unlimited.');
    err.statusCode = 400;
    throw err;
  }
  return Math.floor(num);
}

/**
 * Get a user's configured Daily & Weekly AI token limits and current usage
 */
export async function getUserTokenQuotaStatus(userId) {
  const numId = Number(userId);
  if (!numId) {
    return {
      userId: null,
      dailyLimit: null,
      weeklyLimit: null,
      dailyUsed: 0,
      weeklyUsed: 0,
      dailyRemaining: null,
      weeklyRemaining: null
    };
  }

  let dailyLimit = null;
  let weeklyLimit = null;
  let dailyUsed = 0;
  let weeklyUsed = 0;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const u = (store.users || []).find((item) => Number(item.id) === numId);
    dailyLimit = u?.daily_token_limit !== null && u?.daily_token_limit !== undefined ? Number(u.daily_token_limit) : null;
    weeklyLimit = u?.weekly_token_limit !== null && u?.weekly_token_limit !== undefined ? Number(u.weekly_token_limit) : null;

    const now = Date.now();
    const todayPrefix = new Date(now).toISOString().slice(0, 10);
    const weekAgoMs = now - 7 * 24 * 60 * 60 * 1000;
    const logs = (store.user_token_usage || []).filter((l) => Number(l.user_id) === numId);
    for (const l of logs) {
      const tokens = Number(l.total_tokens) || 0;
      const ts = new Date(l.created_at || 0).getTime();
      if (String(l.created_at || '').slice(0, 10) === todayPrefix) {
        dailyUsed += tokens;
      }
      if (ts >= weekAgoMs) {
        weeklyUsed += tokens;
      }
    }
  } else {
    try {
      const userRows = await executeQuery(
        'SELECT daily_token_limit, weekly_token_limit FROM users WHERE id = ? LIMIT 1',
        [numId]
      );
      if (userRows?.[0]) {
        dailyLimit = userRows[0].daily_token_limit !== null && userRows[0].daily_token_limit !== undefined
          ? Number(userRows[0].daily_token_limit)
          : null;
        weeklyLimit = userRows[0].weekly_token_limit !== null && userRows[0].weekly_token_limit !== undefined
          ? Number(userRows[0].weekly_token_limit)
          : null;
      }

      const usageRows = await executeQuery(
        `SELECT
           COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_tokens ELSE 0 END), 0) AS daily_used,
           COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN total_tokens ELSE 0 END), 0) AS weekly_used
         FROM user_token_usage
         WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
        [numId]
      );
      dailyUsed = Number(usageRows?.[0]?.daily_used || 0);
      weeklyUsed = Number(usageRows?.[0]?.weekly_used || 0);
    } catch (err) {
      logger.warn('[TokenQuota] Failed to read MySQL token quota status:', err.message);
    }
  }

  return {
    userId: numId,
    dailyLimit,
    weeklyLimit,
    dailyUsed,
    weeklyUsed,
    dailyRemaining: dailyLimit !== null ? Math.max(0, dailyLimit - dailyUsed) : null,
    weeklyRemaining: weeklyLimit !== null ? Math.max(0, weeklyLimit - weeklyUsed) : null
  };
}

/**
 * Batch-fetch token usage stats for multiple users (used by Companies Detail page)
 */
export async function getBulkUserTokenUsage(userIds = []) {
  const cleanIds = Array.from(new Set(userIds.map((id) => Number(id)).filter(Boolean)));
  const map = new Map();
  cleanIds.forEach((id) => map.set(id, { dailyUsed: 0, weeklyUsed: 0 }));
  if (cleanIds.length === 0) return map;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const now = Date.now();
    const todayPrefix = new Date(now).toISOString().slice(0, 10);
    const weekAgoMs = now - 7 * 24 * 60 * 60 * 1000;
    for (const l of store.user_token_usage || []) {
      const uid = Number(l.user_id);
      if (!map.has(uid)) continue;
      const entry = map.get(uid);
      const tokens = Number(l.total_tokens) || 0;
      const ts = new Date(l.created_at || 0).getTime();
      if (String(l.created_at || '').slice(0, 10) === todayPrefix) {
        entry.dailyUsed += tokens;
      }
      if (ts >= weekAgoMs) {
        entry.weeklyUsed += tokens;
      }
    }
    return map;
  }

  try {
    const placeholders = cleanIds.map(() => '?').join(',');
    const rows = await executeQuery(
      `SELECT
         user_id,
         COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_tokens ELSE 0 END), 0) AS daily_used,
         COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN total_tokens ELSE 0 END), 0) AS weekly_used
       FROM user_token_usage
       WHERE user_id IN (${placeholders}) AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY user_id`,
      cleanIds
    );
    for (const r of rows || []) {
      map.set(Number(r.user_id), {
        dailyUsed: Number(r.daily_used || 0),
        weeklyUsed: Number(r.weekly_used || 0)
      });
    }
  } catch (err) {
    logger.warn('[TokenQuota] Bulk usage query failed:', err.message);
  }
  return map;
}

/**
 * Throw HTTP 429 if the user has exhausted their Daily or Weekly AI token quota
 */
export async function assertUserWithinTokenQuota(userId) {
  if (!userId) return null;
  const status = await getUserTokenQuotaStatus(userId);

  if (status.dailyLimit !== null && status.dailyUsed >= status.dailyLimit) {
    const err = new Error(
      `Daily AI token limit reached (${status.dailyUsed.toLocaleString()} / ${status.dailyLimit.toLocaleString()} tokens). Contact your administrator.`
    );
    err.statusCode = 429;
    err.code = 'DAILY_TOKEN_LIMIT_EXCEEDED';
    throw err;
  }

  if (status.weeklyLimit !== null && status.weeklyUsed >= status.weeklyLimit) {
    const err = new Error(
      `Weekly AI token limit reached (${status.weeklyUsed.toLocaleString()} / ${status.weeklyLimit.toLocaleString()} tokens). Contact your administrator.`
    );
    err.statusCode = 429;
    err.code = 'WEEKLY_TOKEN_LIMIT_EXCEEDED';
    throw err;
  }

  return status;
}

/**
 * Record AI tokens consumed by a user (for both AI Support Assistant and AI Agent Builder)
 */
export async function recordUserTokenUsage({
  userId,
  businessId = null,
  source = 'ai_support',
  inputTokens = 0,
  outputTokens = 0
}) {
  const numId = Number(userId);
  const inTok = Math.max(0, Number(inputTokens) || 0);
  const outTok = Math.max(0, Number(outputTokens) || 0);
  const rawTokens = inTok + outTok;
  const totalTok = Math.ceil(rawTokens * USER_TOKEN_MULTIPLIER);
  if (!numId || rawTokens <= 0) return;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!Array.isArray(store.user_token_usage)) {
      store.user_token_usage = [];
    }
    store.user_token_usage.push({
      id: store.user_token_usage.length + 1,
      user_id: numId,
      business_id: businessId ? Number(businessId) : null,
      source,
      input_tokens: inTok,
      output_tokens: outTok,
      raw_tokens: rawTokens,
      total_tokens: totalTok,
      created_at: new Date().toISOString()
    });
    saveMemoryStore();
    return;
  }

  try {
    await executeQuery(
      `INSERT INTO user_token_usage (user_id, business_id, source, input_tokens, output_tokens, total_tokens)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [numId, businessId ? Number(businessId) : null, source, inTok, outTok, totalTok]
    );
  } catch (err) {
    logger.warn('[TokenQuota] Failed to record token usage:', err.message);
  }
}

/**
 * Super Admin: Update a user's Daily & Weekly AI token limits (null = unlimited)
 */
export async function updateUserTokenLimits(userId, { dailyTokenLimit, weeklyTokenLimit }) {
  const numId = Number(userId);
  const cleanDaily = normalizeLimit(dailyTokenLimit);
  const cleanWeekly = normalizeLimit(weeklyTokenLimit);

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const u = (store.users || []).find((item) => Number(item.id) === numId);
    if (!u) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }
    u.daily_token_limit = cleanDaily;
    u.weekly_token_limit = cleanWeekly;
    u.updated_at = new Date();
    saveMemoryStore();
    return {
      id: numId,
      daily_token_limit: cleanDaily,
      weekly_token_limit: cleanWeekly
    };
  }

  const rows = await executeQuery('SELECT id FROM users WHERE id = ? LIMIT 1', [numId]);
  if (!rows || rows.length === 0) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  await ensureTokenQuotaSchema();
  await executeQuery(
    'UPDATE users SET daily_token_limit = ?, weekly_token_limit = ?, updated_at = NOW() WHERE id = ?',
    [cleanDaily, cleanWeekly, numId]
  );

  return {
    id: numId,
    daily_token_limit: cleanDaily,
    weekly_token_limit: cleanWeekly
  };
}

export default {
  ensureTokenQuotaSchema,
  getUserTokenQuotaStatus,
  getBulkUserTokenUsage,
  assertUserWithinTokenQuota,
  recordUserTokenUsage,
  updateUserTokenLimits
};
