import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { encryptToken, decryptToken } from '../../utils/crypto.js';

function ensureOAuthStore() {
  const store = getMemoryStore();
  if (!store.user_oauth_tokens) store.user_oauth_tokens = [];
  return store.user_oauth_tokens;
}

/**
 * Store or update a user-delegated OAuth token encrypted at rest (AES-256-GCM)
 */
export async function storeUserOAuthToken({
  tenantId,
  userId,
  provider,
  accessToken,
  refreshToken = null,
  scopes = [],
  expiresAt = null
}) {
  if (!tenantId || !userId || !provider || !accessToken) {
    const err = new Error('tenantId, userId, provider, and accessToken are required');
    err.statusCode = 400;
    throw err;
  }

  const encAccess = encryptToken(accessToken);
  const encRefresh = refreshToken ? encryptToken(refreshToken) : null;
  const scopeStr = Array.isArray(scopes) ? scopes.join(',') : String(scopes || '');
  const nowIso = new Date().toISOString();

  if (isUsingFallback()) {
    const list = ensureOAuthStore();
    const existing = list.find(
      (t) => Number(t.business_id) === Number(tenantId) && Number(t.user_id) === Number(userId) && t.provider === provider
    );
    if (existing) {
      existing.encrypted_access_token = encAccess;
      existing.encrypted_refresh_token = encRefresh || existing.encrypted_refresh_token;
      existing.scopes = scopeStr;
      existing.expires_at = expiresAt ? new Date(expiresAt).toISOString() : null;
      existing.revoked_at = null;
      existing.updated_at = nowIso;
    } else {
      list.push({
        id: list.length + 1,
        business_id: Number(tenantId),
        user_id: Number(userId),
        provider,
        encrypted_access_token: encAccess,
        encrypted_refresh_token: encRefresh,
        scopes: scopeStr,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        revoked_at: null,
        created_at: nowIso,
        updated_at: nowIso
      });
    }
    saveMemoryStore();
    return { provider, scopes: scopeStr.split(',').filter(Boolean), expiresAt, status: 'active' };
  }

  await executeQuery(
    `INSERT INTO user_oauth_tokens
       (business_id, user_id, provider, encrypted_access_token, encrypted_refresh_token, scopes, expires_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
     ON DUPLICATE KEY UPDATE
       encrypted_access_token = VALUES(encrypted_access_token),
       encrypted_refresh_token = COALESCE(VALUES(encrypted_refresh_token), encrypted_refresh_token),
       scopes = VALUES(scopes),
       expires_at = VALUES(expires_at),
       revoked_at = NULL,
       updated_at = NOW()`,
    [Number(tenantId), Number(userId), provider, encAccess, encRefresh, scopeStr, expiresAt ? new Date(expiresAt) : null]
  );

  return { provider, scopes: scopeStr.split(',').filter(Boolean), expiresAt, status: 'active' };
}

/**
 * Retrieve and validate a user's OAuth token for backend tool execution ONLY.
 * Never returns raw tokens in list/UI APIs.
 */
export async function getAuthorizedOAuthToken({ tenantId, userId, provider, refreshHandler = null }) {
  if (!tenantId || !userId || !provider) {
    const err = new Error('User-delegated OAuth authentication required for this resource.');
    err.statusCode = 403;
    err.code = 'OAUTH_CONTEXT_MISSING';
    throw err;
  }

  let record = null;
  if (isUsingFallback()) {
    const list = ensureOAuthStore();
    record = list.find(
      (t) => Number(t.business_id) === Number(tenantId) && Number(t.user_id) === Number(userId) && t.provider === provider
    );
  } else {
    const rows = await executeQuery(
      `SELECT * FROM user_oauth_tokens WHERE business_id = ? AND user_id = ? AND provider = ? LIMIT 1`,
      [Number(tenantId), Number(userId), provider]
    );
    record = rows?.[0] || null;
  }

  if (!record) {
    const err = new Error(`No OAuth connection found for provider "${provider}".`);
    err.statusCode = 403;
    err.code = 'OAUTH_NOT_CONNECTED';
    throw err;
  }

  if (record.revoked_at) {
    const err = new Error(`OAuth token for "${provider}" has been revoked.`);
    err.statusCode = 401;
    err.code = 'OAUTH_TOKEN_REVOKED';
    throw err;
  }

  const isExpired = record.expires_at && new Date(record.expires_at).getTime() <= Date.now();
  if (isExpired) {
    if (typeof refreshHandler === 'function' && record.encrypted_refresh_token) {
      const plainRefresh = decryptToken(record.encrypted_refresh_token);
      const refreshed = await refreshHandler(plainRefresh);
      if (refreshed?.accessToken) {
        await storeUserOAuthToken({
          tenantId,
          userId,
          provider,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken || plainRefresh,
          scopes: record.scopes ? String(record.scopes).split(',').filter(Boolean) : [],
          expiresAt: refreshed.expiresAt || new Date(Date.now() + 3600_000).toISOString()
        });
        return {
          accessToken: refreshed.accessToken,
          scopes: record.scopes ? String(record.scopes).split(',').filter(Boolean) : [],
          refreshed: true
        };
      }
    }
    const err = new Error(`OAuth token for "${provider}" has expired.`);
    err.statusCode = 401;
    err.code = 'OAUTH_TOKEN_EXPIRED';
    throw err;
  }

  const accessToken = decryptToken(record.encrypted_access_token);
  if (!accessToken) {
    const err = new Error('Unable to decrypt OAuth token.');
    err.statusCode = 500;
    err.code = 'OAUTH_DECRYPT_FAILED';
    throw err;
  }

  return {
    accessToken,
    scopes: record.scopes ? String(record.scopes).split(',').filter(Boolean) : [],
    refreshed: false
  };
}

/**
 * Revoke a user's OAuth token
 */
export async function revokeUserOAuthToken({ tenantId, userId, provider }) {
  const nowIso = new Date().toISOString();
  if (isUsingFallback()) {
    const list = ensureOAuthStore();
    const record = list.find(
      (t) => Number(t.business_id) === Number(tenantId) && Number(t.user_id) === Number(userId) && t.provider === provider
    );
    if (record) {
      record.revoked_at = nowIso;
      saveMemoryStore();
    }
    return { success: true, revokedAt: nowIso };
  }

  await executeQuery(
    `UPDATE user_oauth_tokens SET revoked_at = NOW(), updated_at = NOW()
     WHERE business_id = ? AND user_id = ? AND provider = ?`,
    [Number(tenantId), Number(userId), provider]
  );
  return { success: true, revokedAt: nowIso };
}

/**
 * Safe metadata listing for frontend — NEVER includes encrypted or plaintext tokens
 */
export async function listUserOAuthConnections({ tenantId, userId }) {
  if (isUsingFallback()) {
    return ensureOAuthStore()
      .filter((t) => Number(t.business_id) === Number(tenantId) && Number(t.user_id) === Number(userId))
      .map((t) => ({
        id: t.id,
        provider: t.provider,
        scopes: t.scopes ? String(t.scopes).split(',').filter(Boolean) : [],
        expiresAt: t.expires_at,
        revokedAt: t.revoked_at,
        status: t.revoked_at ? 'revoked' : (t.expires_at && new Date(t.expires_at) <= new Date() ? 'expired' : 'active')
      }));
  }

  let rows = [];
  try {
    rows = await executeQuery(
      `SELECT id, provider, scopes, expires_at, revoked_at FROM user_oauth_tokens
       WHERE business_id = ? AND user_id = ?`,
      [Number(tenantId), Number(userId)]
    );
  } catch (err) {
    if (err?.code === 'ER_NO_SUCH_TABLE') {
      return [];
    }
    throw err;
  }
  return (rows || []).map((t) => ({
    id: t.id,
    provider: t.provider,
    scopes: t.scopes ? String(t.scopes).split(',').filter(Boolean) : [],
    expiresAt: t.expires_at,
    revokedAt: t.revoked_at,
    status: t.revoked_at ? 'revoked' : (t.expires_at && new Date(t.expires_at) <= new Date() ? 'expired' : 'active')
  }));
}
