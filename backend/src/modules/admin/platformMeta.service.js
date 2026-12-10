import crypto from 'crypto';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { encryptToken, decryptToken } from '../../utils/crypto.js';
import logger from '../../utils/logger.js';
import axios from 'axios';

const DEFAULT_API_VERSION = process.env.WHATSAPP_API_VERSION || 'v21.0';

function parseProfiles(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function maskSecretValue(raw) {
  if (!raw || raw.length < 8) return raw ? '••••' : '';
  return `${raw.slice(0, 4)}••••${raw.slice(-4)}`;
}

async function ensureProfilesColumn() {
  if (isUsingFallback()) return;
  try {
    const cols = await executeQuery("SHOW COLUMNS FROM platform_meta_configs LIKE 'profiles_json'");
    if (!cols || cols.length === 0) {
      await executeQuery('ALTER TABLE platform_meta_configs ADD COLUMN profiles_json LONGTEXT NULL');
    }
  } catch (_) {}
}

function resolveActiveProfile(rawProfiles = []) {
  const valid = rawProfiles
    .filter((p) => p && p.enabled !== false && p.metaAppId)
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  if (valid.length === 0) return null;
  const candidate = valid[0];
  const decSecret = candidate.encryptedMetaAppSecret ? decryptToken(candidate.encryptedMetaAppSecret) : '';
  return {
    ...candidate,
    decryptedSecret: decSecret ? String(decSecret).trim() : ''
  };
}

/**
 * Retrieve Platform Meta Developer App Configuration (SuperAdmin only)
 * Secrets are ALWAYS masked before returning to the caller.
 */
export async function getPlatformMetaConfig() {
  let record = null;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    record = store.platform_meta_configs?.[0] || null;
  } else {
    try {
      const rows = await executeQuery('SELECT * FROM platform_meta_configs ORDER BY id ASC LIMIT 1');
      record = rows?.[0] || null;
    } catch (e) {
      logger.warn('[PlatformMeta] DB query fallback:', e.message);
    }
  }

  // Toggle: Whether to allow falling back to server .env variables
  const useEnvFallback = record?.use_env_fallback !== undefined ? Boolean(record.use_env_fallback) : true;

  // DB Values
  const dbAppId = (record?.meta_app_id || '').trim();
  let dbSecret = '';
  if (record?.encrypted_meta_app_secret) {
    const dbDecrypted = decryptToken(record.encrypted_meta_app_secret);
    if (dbDecrypted && !dbDecrypted.startsWith('sec_test_') && !dbDecrypted.includes(':')) {
      dbSecret = dbDecrypted.trim();
    }
  }
  const dbConfigId = (record?.embedded_signup_config_id || '').trim();
  const dbVersion = (record?.graph_api_version || '').trim();
  const dbVerifyToken = (record?.webhook_verify_token || '').trim();

  // Env Values
  const envAppId = (process.env.META_APP_ID || '').trim();
  const envSecret = (process.env.META_APP_SECRET || '').trim();
  const isEnvSecretValid = Boolean(
    envSecret && 
    !envSecret.includes('yahan_') && 
    !envSecret.includes('paste_karein') && 
    envSecret !== 'your_meta_app_secret' && 
    envSecret.length >= 16 &&
    !envSecret.includes(':')
  );
  const envConfigId = (process.env.META_EMBEDDED_SIGNUP_CONFIG_ID || '').trim();
  const envVersion = (process.env.WHATSAPP_API_VERSION || DEFAULT_API_VERSION).trim();
  const envVerifyToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || process.env.META_WEBHOOK_VERIFY_TOKEN || 'campaignflow_secure_webhook_token_2026').trim();

  let appId = '';
  let rawSecret = '';
  let configId = '';
  let apiVersion = DEFAULT_API_VERSION;
  let verifyToken = 'campaignflow_secure_webhook_token_2026';
  let activeSource = 'database';

  const isDbSecretValid = Boolean(
    dbSecret && 
    !dbSecret.includes(':') && 
    !dbSecret.startsWith('sec_test_') && 
    !dbSecret.includes('placeholder') && 
    dbSecret.length >= 16
  );

  const rawProfiles = parseProfiles(record?.profiles_json);
  const activeProfile = resolveActiveProfile(rawProfiles);

  const safeProfiles = rawProfiles.map((p) => {
    const dec = p.encryptedMetaAppSecret ? decryptToken(p.encryptedMetaAppSecret) : '';
    return {
      id: p.id,
      name: p.name,
      metaAppId: p.metaAppId,
      appSecretMasked: dec ? maskSecretValue(String(dec).trim()) : '••••',
      embeddedSignupConfigId: p.embeddedSignupConfigId || '',
      graphApiVersion: p.graphApiVersion || DEFAULT_API_VERSION,
      webhookVerifyToken: p.webhookVerifyToken || 'campaignflow_secure_webhook_token_2026',
      enabled: p.enabled !== false,
      isDefault: Boolean(p.isDefault),
      isActive: Boolean(activeProfile && activeProfile.id === p.id),
      createdAt: p.createdAt || null
    };
  });

  if (activeProfile && activeProfile.decryptedSecret) {
    // ACTIVE PROFILE MODE: Use the selected enabled Meta App profile
    appId = String(activeProfile.metaAppId).trim();
    rawSecret = activeProfile.decryptedSecret;
    configId = (activeProfile.embeddedSignupConfigId || '').trim();
    apiVersion = (activeProfile.graphApiVersion || DEFAULT_API_VERSION).trim();
    verifyToken = (activeProfile.webhookVerifyToken || 'campaignflow_secure_webhook_token_2026').trim();
    activeSource = 'profile';
  } else if (!useEnvFallback) {
    // STRICT DATABASE MODE (when all profiles are OFF & env fallback is OFF)
    appId = dbAppId;
    rawSecret = isDbSecretValid ? dbSecret : '';
    configId = dbConfigId;
    apiVersion = dbVersion || DEFAULT_API_VERSION;
    verifyToken = dbVerifyToken || 'campaignflow_secure_webhook_token_2026';
    activeSource = dbAppId ? 'database' : 'none';
  } else {
    // ALL PROFILES OFF -> BY DEFAULT USE .ENV (fallback to legacy DB if .env empty)
    appId = envAppId || dbAppId || '1504824461464867';
    rawSecret = isEnvSecretValid ? envSecret : (isDbSecretValid ? dbSecret : '');
    configId = envConfigId || dbConfigId;
    apiVersion = envVersion || dbVersion || DEFAULT_API_VERSION;
    verifyToken = envVerifyToken || dbVerifyToken;
    activeSource = (envAppId || isEnvSecretValid) ? 'env' : (dbAppId ? 'database' : 'none');
  }

  const hasSecret = Boolean(rawSecret && rawSecret.length >= 10);
  const isEnabled = record?.is_enabled !== undefined ? Boolean(record.is_enabled) : true;

  // Evaluate missing fields
  const missingFields = [];
  if (!appId || !/^\d{10,24}$/.test(String(appId).trim())) missingFields.push('Meta App ID');
  if (!hasSecret) missingFields.push('Meta App Secret');
  if (!configId) missingFields.push('Embedded Signup Configuration ID (Recommended for Custom Onboarding)');

  let readinessStatus = 'ready';
  if (missingFields.includes('Meta App ID') || missingFields.includes('Meta App Secret')) {
    readinessStatus = 'missing_credentials';
  } else if (!isEnabled) {
    readinessStatus = 'disabled';
  }

  const backendUrl = process.env.BACKEND_URL || 'https://whatsapp.bhaktisong.fun';
  const webhookCallbackUrl = `${backendUrl}/api/webhooks/whatsapp`;

  return {
    metaAppId: appId,
    appSecretConfigured: hasSecret,
    appSecretMasked: hasSecret ? '••••••••••••••••••••••••' : '',
    embeddedSignupConfigId: configId,
    graphApiVersion: apiVersion,
    webhookVerifyToken: verifyToken,
    webhookCallbackUrl,
    isEnabled,
    useEnvFallback,
    activeSource,
    activeProfileId: activeProfile?.id || null,
    activeProfileName: activeProfile?.name || null,
    profiles: safeProfiles,
    envDefault: {
      id: 'env_default',
      name: 'Server .env (Default)',
      metaAppId: envAppId || '',
      appSecretMasked: isEnvSecretValid ? maskSecretValue(envSecret) : 'Not set',
      embeddedSignupConfigId: envConfigId || '',
      graphApiVersion: envVersion || DEFAULT_API_VERSION,
      webhookVerifyToken: envVerifyToken,
      isEnvDefault: true,
      isActive: activeSource === 'env'
    },
    readinessStatus,
    isReady: readinessStatus === 'ready',
    missingFields,
    lastTestedAt: record?.last_tested_at || null,
    requiredPermissions: [
      'whatsapp_business_management',
      'whatsapp_business_messaging'
    ],
    supportedIntegration: 'Official Meta Embedded Signup (Facebook Login for Business Tech Provider)'
  };
}

/**
 * Save and encrypt Platform-Level Meta Configuration (SuperAdmin only)
 */
export async function savePlatformMetaConfig(payload = {}, adminUserId = 1) {
  const {
    metaAppId,
    metaAppSecret,
    embeddedSignupConfigId,
    graphApiVersion = DEFAULT_API_VERSION,
    webhookVerifyToken,
    isEnabled = true,
    useEnvFallback = true
  } = payload;

  if (!metaAppId || !/^\d{10,24}$/.test(String(metaAppId).trim())) {
    const err = new Error('A valid numeric Meta App ID is required (10-24 digits).');
    err.statusCode = 400;
    throw err;
  }

  const cleanAppId = String(metaAppId).trim();
  const cleanConfigId = embeddedSignupConfigId ? String(embeddedSignupConfigId).trim() : null;
  const cleanVersion = graphApiVersion ? String(graphApiVersion).trim() : DEFAULT_API_VERSION;
  const cleanVerifyToken = webhookVerifyToken ? String(webhookVerifyToken).trim() : 'campaignflow_secure_webhook_token_2026';

  let encryptedSecret = null;
  if (metaAppSecret && metaAppSecret.trim() && !metaAppSecret.includes('••••')) {
    encryptedSecret = encryptToken(metaAppSecret.trim());
  }

  const envSecret = (process.env.META_APP_SECRET || '').trim();
  const isEnvSecretValid = Boolean(
    envSecret && 
    !envSecret.includes('yahan_') && 
    !envSecret.includes('paste_karein') && 
    envSecret !== 'your_meta_app_secret' && 
    envSecret.length >= 16 &&
    !envSecret.includes(':')
  );

  const now = new Date();

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.platform_meta_configs) store.platform_meta_configs = [];
    let current = store.platform_meta_configs[0];

    if (!encryptedSecret && current?.encrypted_meta_app_secret) {
      encryptedSecret = current.encrypted_meta_app_secret;
    }

    const readinessStatus = (cleanAppId && encryptedSecret) ? 'ready' : 'incomplete';

    if (current) {
      current.meta_app_id = cleanAppId;
      if (encryptedSecret) current.encrypted_meta_app_secret = encryptedSecret;
      current.embedded_signup_config_id = cleanConfigId;
      current.graph_api_version = cleanVersion;
      current.webhook_verify_token = cleanVerifyToken;
      current.is_enabled = isEnabled ? 1 : 0;
      current.use_env_fallback = useEnvFallback ? 1 : 0;
      current.readiness_status = readinessStatus;
      current.updated_at = now;
    } else {
      current = {
        id: 1,
        meta_app_id: cleanAppId,
        encrypted_meta_app_secret: encryptedSecret || '',
        embedded_signup_config_id: cleanConfigId,
        graph_api_version: cleanVersion,
        webhook_verify_token: cleanVerifyToken,
        is_enabled: isEnabled ? 1 : 0,
        use_env_fallback: useEnvFallback ? 1 : 0,
        readiness_status: readinessStatus,
        created_at: now,
        updated_at: now
      };
      store.platform_meta_configs.push(current);
    }
    saveMemoryStore();
  } else {
    // MySQL persistent update
    const [existing] = await executeQuery('SELECT id, encrypted_meta_app_secret FROM platform_meta_configs LIMIT 1');
    if (!encryptedSecret && existing?.encrypted_meta_app_secret) {
      encryptedSecret = existing.encrypted_meta_app_secret;
    }

    // Auto-heal if database secret is undecryptable or missing
    if (encryptedSecret) {
      const testDec = decryptToken(encryptedSecret);
      if (!testDec || testDec.length < 10) {
        encryptedSecret = null;
      }
    }
    if (!encryptedSecret && isEnvSecretValid) {
      encryptedSecret = encryptToken(envSecret);
    }

    const readinessStatus = (cleanAppId && encryptedSecret) ? 'ready' : 'incomplete';

    if (existing) {
      try {
        await executeQuery(
          `UPDATE platform_meta_configs 
           SET meta_app_id = ?, 
               encrypted_meta_app_secret = COALESCE(?, encrypted_meta_app_secret), 
               embedded_signup_config_id = ?, 
               graph_api_version = ?, 
               webhook_verify_token = ?, 
               is_enabled = ?, 
               use_env_fallback = ?,
               readiness_status = ?, 
               updated_at = NOW() 
           WHERE id = ?`,
          [cleanAppId, encryptedSecret, cleanConfigId, cleanVersion, cleanVerifyToken, isEnabled ? 1 : 0, useEnvFallback ? 1 : 0, readinessStatus, existing.id]
        );
      } catch (colErr) {
        // Fallback for legacy DB table missing use_env_fallback column
        await executeQuery('ALTER TABLE platform_meta_configs ADD COLUMN use_env_fallback TINYINT(1) DEFAULT 1 AFTER is_enabled').catch(() => {});
        await executeQuery(
          `UPDATE platform_meta_configs 
           SET meta_app_id = ?, 
               encrypted_meta_app_secret = COALESCE(?, encrypted_meta_app_secret), 
               embedded_signup_config_id = ?, 
               graph_api_version = ?, 
               webhook_verify_token = ?, 
               is_enabled = ?, 
               readiness_status = ?, 
               updated_at = NOW() 
           WHERE id = ?`,
          [cleanAppId, encryptedSecret, cleanConfigId, cleanVersion, cleanVerifyToken, isEnabled ? 1 : 0, readinessStatus, existing.id]
        );
      }
    } else {
      try {
        await executeQuery(
          `INSERT INTO platform_meta_configs 
           (meta_app_id, encrypted_meta_app_secret, embedded_signup_config_id, graph_api_version, webhook_verify_token, is_enabled, use_env_fallback, readiness_status, created_at, updated_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [cleanAppId, encryptedSecret || '', cleanConfigId, cleanVersion, cleanVerifyToken, isEnabled ? 1 : 0, useEnvFallback ? 1 : 0, readinessStatus]
        );
      } catch (colErr) {
        await executeQuery('ALTER TABLE platform_meta_configs ADD COLUMN use_env_fallback TINYINT(1) DEFAULT 1 AFTER is_enabled').catch(() => {});
        await executeQuery(
          `INSERT INTO platform_meta_configs 
           (meta_app_id, encrypted_meta_app_secret, embedded_signup_config_id, graph_api_version, webhook_verify_token, is_enabled, readiness_status, created_at, updated_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [cleanAppId, encryptedSecret || '', cleanConfigId, cleanVersion, cleanVerifyToken, isEnabled ? 1 : 0, readinessStatus]
        );
      }
    }
  }

  // Audit log entry
  try {
    await executeQuery(
      `INSERT INTO audit_logs (user_id, business_id, action, entity_type, entity_id, new_values, created_at)
       VALUES (?, NULL, 'UPDATE_PLATFORM_META_CONFIG', 'platform_meta_configs', 1, ?, NOW())`,
      [adminUserId || 1, JSON.stringify({ appId: cleanAppId, isEnabled })]
    );
  } catch (_) {}

  logger.info(`[PlatformMeta] Platform Meta Developer App (${cleanAppId}) updated by SuperAdmin.`);
  return getPlatformMetaConfig();
}

/**
 * Test Platform Meta Credentials against Meta Graph API
 */
export async function testPlatformMetaConfig(overrides = {}) {
  const config = await getPlatformMetaConfig();
  const savedSecret = await getDecryptedPlatformSecret();

  const targetAppId = overrides?.metaAppId ? String(overrides.metaAppId).trim() : config.metaAppId;
  const overrideSecret = overrides?.metaAppSecret ? String(overrides.metaAppSecret).trim() : '';
  const rawSecret = (overrideSecret && !overrideSecret.includes('••••')) ? overrideSecret : savedSecret;
  const version = (overrides?.graphApiVersion ? String(overrides.graphApiVersion).trim() : '') || config.graphApiVersion || DEFAULT_API_VERSION;

  if (!targetAppId || !rawSecret) {
    return {
      success: false,
      isValid: false,
      status: 'INCOMPLETE',
      message: 'Both Meta App ID and Meta App Secret must be configured to run verification.'
    };
  }

  // If in mock or placeholder mode
  if (rawSecret.includes('yahan_') || rawSecret === 'your_meta_app_secret' || process.env.NODE_ENV === 'test') {
    return {
      success: true,
      isValid: true,
      status: 'VERIFIED_MOCK',
      appId: targetAppId,
      appName: 'CampaignFlow WhatsApp SaaS Platform (Development)',
      message: 'Platform Meta App credentials verified in test/development mode.'
    };
  }

  try {
    const response = await axios.get(`https://graph.facebook.com/${version}/${targetAppId}`, {
      params: {
        access_token: `${targetAppId}|${rawSecret}`,
        fields: 'id,name,link'
      },
      timeout: 8000
    });

    const now = new Date();
    // Update last_tested_at
    if (isUsingFallback()) {
      const store = getMemoryStore();
      if (store.platform_meta_configs?.[0]) store.platform_meta_configs[0].last_tested_at = now;
      saveMemoryStore();
    } else {
      await executeQuery('UPDATE platform_meta_configs SET last_tested_at = NOW(), readiness_status = "ready" WHERE id = 1');
    }

    return {
      success: true,
      isValid: true,
      status: 'LIVE_VERIFIED',
      appId: response.data.id,
      appName: response.data.name || 'Verified SaaS Meta App',
      message: `Meta Graph API connection verified! Connected as "${response.data.name}".`
    };
  } catch (error) {
    const errData = error.response?.data?.error || null;
    logger.warn('[PlatformMeta] Meta App validation failed:', errData || error.message);

    return {
      success: false,
      isValid: false,
      status: 'INVALID_CREDENTIALS',
      message: errData?.message || error.message || 'Meta App ID or Secret rejected by Meta API.'
    };
  }
}

/**
 * Check Platform Readiness for Client Onboarding
 * Called by client before launching "Continue with Facebook".
 * Never exposes secrets or internal errors to client tenants.
 */
export async function checkClientPlatformReadiness() {
  const config = await getPlatformMetaConfig();
  const rawSecret = await getDecryptedPlatformSecret();

  const isConfigured = Boolean(
    config.metaAppId && 
    rawSecret && 
    config.isEnabled && 
    config.readinessStatus !== 'disabled'
  );

  return {
    isReady: isConfigured,
    appId: config.metaAppId || (isConfigured ? config.metaAppId : null),
    platformAppId: config.metaAppId || (isConfigured ? config.metaAppId : null),
    platformApp: {
      appId: config.metaAppId,
      version: config.graphApiVersion,
      hasConfigId: Boolean(config.embeddedSignupConfigId),
      configId: config.embeddedSignupConfigId || null
    },
    hasConfigId: Boolean(config.embeddedSignupConfigId),
    configId: config.embeddedSignupConfigId || null,
    clientMessage: isConfigured
      ? 'Platform Meta integration is ready. You can connect your official WhatsApp Business Account.'
      : 'WhatsApp connection is currently being configured by our platform administrator. Please try again later.'
  };
}

/**
 * Internal helper: Get decrypted platform secret for server-side operations
 */
export async function getDecryptedPlatformSecret() {
  let rec = null;
  if (isUsingFallback()) {
    const store = getMemoryStore();
    rec = store.platform_meta_configs?.[0];
  } else {
    try {
      const [row] = await executeQuery('SELECT encrypted_meta_app_secret, use_env_fallback, profiles_json FROM platform_meta_configs LIMIT 1');
      rec = row;
    } catch (_) {
      try {
        const [row] = await executeQuery('SELECT encrypted_meta_app_secret, use_env_fallback FROM platform_meta_configs LIMIT 1');
        rec = row;
      } catch (_) {}
    }
  }

  // 1. If an enabled Meta App Profile is active, always use its secret
  const activeProfile = resolveActiveProfile(parseProfiles(rec?.profiles_json));
  if (activeProfile?.decryptedSecret) {
    return activeProfile.decryptedSecret;
  }

  const useEnvFallback = rec?.use_env_fallback !== undefined ? Boolean(rec.use_env_fallback) : true;
  let dbSecret = null;
  if (rec?.encrypted_meta_app_secret) {
    dbSecret = decryptToken(rec.encrypted_meta_app_secret);
    if (dbSecret) dbSecret = String(dbSecret).trim();
  }

  const envSecret = (process.env.META_APP_SECRET || '').trim();
  const isEnvValid = Boolean(
    envSecret && 
    !envSecret.includes('yahan_') && 
    !envSecret.includes('paste_karein') && 
    envSecret !== 'your_meta_app_secret' && 
    envSecret.length >= 16 &&
    !envSecret.includes(':')
  );

  const isDbSecretValid = Boolean(
    dbSecret && 
    !dbSecret.includes(':') && 
    !dbSecret.startsWith('sec_test_') && 
    !dbSecret.includes('placeholder') && 
    dbSecret.length >= 16
  );

  // 2. When all profiles are OFF and env fallback is ON, use .env by default
  if (useEnvFallback && isEnvValid) {
    return envSecret;
  }

  if (isDbSecretValid) {
    return dbSecret;
  }

  // Allow sec_test_ ONLY in test environment
  if (process.env.NODE_ENV === 'test' && dbSecret && dbSecret.startsWith('sec_test_')) {
    return dbSecret;
  }

  return '';
}

/**
 * Get Platform Meta Monitoring & Health Metrics
 */
export async function getMetaIntegrationMonitoring() {
  const config = await getPlatformMetaConfig();

  let totalAccounts = 0;
  let uniqueWabas = 0;
  let connectedAccounts = 0;
  let attentionRequired = 0;
  let totalTenantsWithWa = 0;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const accs = store.whatsapp_accounts || [];
    totalAccounts = accs.length;
    uniqueWabas = new Set(accs.map(a => a.waba_id)).size;
    connectedAccounts = accs.filter(a => a.connection_status === 'CONNECTED').length;
    attentionRequired = accs.filter(a => ['ACTION_REQUIRED', 'PERMISSION_ERROR', 'TOKEN_EXPIRED'].includes(a.connection_status)).length;
    totalTenantsWithWa = new Set(accs.map(a => a.business_id)).size;
  } else {
    try {
      const [waStats] = await executeQuery(`
        SELECT 
          COUNT(*) as totalAccounts,
          COUNT(DISTINCT waba_id) as uniqueWabas,
          COUNT(DISTINCT business_id) as totalTenants,
          SUM(CASE WHEN connection_status = 'CONNECTED' THEN 1 ELSE 0 END) as connectedAccounts,
          SUM(CASE WHEN connection_status IN ('ACTION_REQUIRED', 'PERMISSION_ERROR', 'TOKEN_EXPIRED') THEN 1 ELSE 0 END) as attentionRequired
        FROM whatsapp_accounts
      `);
      totalAccounts = waStats?.totalAccounts || 0;
      uniqueWabas = waStats?.uniqueWabas || 0;
      totalTenantsWithWa = waStats?.totalTenants || 0;
      connectedAccounts = waStats?.connectedAccounts || 0;
      attentionRequired = waStats?.attentionRequired || 0;
    } catch (_) {}
  }

  return {
    platformAppId: config.metaAppId,
    readinessStatus: config.readinessStatus,
    isEnabled: config.isEnabled,
    totalTenantsConnected: totalTenantsWithWa,
    totalConnectedWABAs: uniqueWabas,
    totalConnectedPhoneNumbers: totalAccounts,
    activeConnections: connectedAccounts,
    requiresAttention: attentionRequired,
    lastTestedAt: config.lastTestedAt
  };
}

async function readRawProfiles() {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    return parseProfiles(store.platform_meta_configs?.[0]?.profiles_json);
  }
  await ensureProfilesColumn();
  try {
    const rows = await executeQuery('SELECT id, profiles_json FROM platform_meta_configs ORDER BY id ASC LIMIT 1');
    return parseProfiles(rows?.[0]?.profiles_json);
  } catch (_) {
    return [];
  }
}

async function persistProfilesList(profiles) {
  const jsonStr = JSON.stringify(profiles);
  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!Array.isArray(store.platform_meta_configs) || store.platform_meta_configs.length === 0) {
      store.platform_meta_configs = [{
        id: 1,
        meta_app_id: process.env.META_APP_ID || '1504824461464867',
        encrypted_meta_app_secret: process.env.META_APP_SECRET ? encryptToken(process.env.META_APP_SECRET) : '',
        embedded_signup_config_id: process.env.META_EMBEDDED_SIGNUP_CONFIG_ID || '',
        graph_api_version: DEFAULT_API_VERSION,
        webhook_verify_token: 'campaignflow_secure_webhook_token_2026',
        is_enabled: 1,
        use_env_fallback: 1,
        readiness_status: 'ready',
        profiles_json: jsonStr,
        created_at: new Date(),
        updated_at: new Date()
      }];
    } else {
      store.platform_meta_configs[0].profiles_json = jsonStr;
      store.platform_meta_configs[0].updated_at = new Date();
    }
    saveMemoryStore();
    return;
  }

  await ensureProfilesColumn();
  const existing = await executeQuery('SELECT id FROM platform_meta_configs ORDER BY id ASC LIMIT 1');
  if (existing && existing.length > 0) {
    await executeQuery('UPDATE platform_meta_configs SET profiles_json = ?, updated_at = NOW() WHERE id = ?', [
      jsonStr,
      existing[0].id
    ]);
  } else {
    await executeQuery(
      `INSERT INTO platform_meta_configs
       (meta_app_id, encrypted_meta_app_secret, embedded_signup_config_id, graph_api_version, webhook_verify_token, is_enabled, use_env_fallback, readiness_status, profiles_json, created_at, updated_at)
       VALUES (?, '', NULL, ?, 'campaignflow_secure_webhook_token_2026', 1, 1, 'ready', ?, NOW(), NOW())`,
      [process.env.META_APP_ID || '1504824461464867', DEFAULT_API_VERSION, jsonStr]
    );
  }
}

/**
 * SuperAdmin: Add & Live-Verify a new Platform Meta App Profile
 */
export async function addMetaAppProfile(payload = {}, adminUserId = 1) {
  const {
    name,
    metaAppId,
    metaAppSecret,
    embeddedSignupConfigId = '',
    graphApiVersion = DEFAULT_API_VERSION,
    webhookVerifyToken = 'campaignflow_secure_webhook_token_2026',
    enabled = true,
    isDefault = false
  } = payload;

  if (!name || !String(name).trim()) {
    const err = new Error('Profile name is required.');
    err.statusCode = 400;
    throw err;
  }
  const cleanAppId = String(metaAppId || '').trim();
  if (!/^\d{10,24}$/.test(cleanAppId)) {
    const err = new Error('A valid numeric Meta App ID is required (10-24 digits).');
    err.statusCode = 400;
    throw err;
  }
  const cleanSecret = String(metaAppSecret || '').trim();
  if (!cleanSecret || cleanSecret.includes('••••')) {
    const err = new Error('Valid Meta App Secret is required.');
    err.statusCode = 400;
    throw err;
  }
  const cleanVersion = String(graphApiVersion || DEFAULT_API_VERSION).trim();

  // Live verify with Meta Graph API before saving
  const verification = await testPlatformMetaConfig({
    metaAppId: cleanAppId,
    metaAppSecret: cleanSecret,
    graphApiVersion: cleanVersion
  });
  if (!verification.success) {
    const err = new Error(verification.message || 'Meta App verification failed.');
    err.statusCode = 422;
    throw err;
  }

  const current = await readRawProfiles();
  const shouldBeDefault = Boolean(isDefault) || current.length === 0;
  const updated = shouldBeDefault ? current.map((p) => ({ ...p, isDefault: false })) : [...current];

  updated.push({
    id: crypto.randomUUID(),
    name: String(name).trim(),
    metaAppId: cleanAppId,
    encryptedMetaAppSecret: encryptToken(cleanSecret),
    embeddedSignupConfigId: embeddedSignupConfigId ? String(embeddedSignupConfigId).trim() : '',
    graphApiVersion: cleanVersion,
    webhookVerifyToken: webhookVerifyToken ? String(webhookVerifyToken).trim() : 'campaignflow_secure_webhook_token_2026',
    enabled: Boolean(enabled),
    isDefault: shouldBeDefault,
    createdAt: new Date().toISOString()
  });

  await persistProfilesList(updated);
  logger.info(`[PlatformMeta] Added Meta App Profile "${name}" (${cleanAppId}) by Admin ${adminUserId}.`);
  const summary = await getPlatformMetaConfig();
  return { ...summary, verification };
}

/**
 * SuperAdmin: Toggle ON/OFF or Set Primary Default on a Meta App Profile
 */
export async function updateMetaAppProfile(profileId, { enabled, isDefault } = {}) {
  const current = await readRawProfiles();
  const idx = current.findIndex((p) => p.id === profileId);
  if (idx === -1) {
    const err = new Error('Meta App profile not found.');
    err.statusCode = 404;
    throw err;
  }

  const updated = current.map((p, i) => {
    if (i !== idx) {
      return isDefault === true ? { ...p, isDefault: false } : p;
    }
    return {
      ...p,
      ...(enabled !== undefined ? { enabled: Boolean(enabled) } : {}),
      ...(isDefault !== undefined ? { isDefault: Boolean(isDefault), ...(isDefault ? { enabled: true } : {}) } : {})
    };
  });

  await persistProfilesList(updated);
  return getPlatformMetaConfig();
}

/**
 * SuperAdmin: Delete a Meta App Profile
 */
export async function deleteMetaAppProfile(profileId) {
  const current = await readRawProfiles();
  const target = current.find((p) => p.id === profileId);
  if (!target) {
    const err = new Error('Meta App profile not found.');
    err.statusCode = 404;
    throw err;
  }

  let updated = current.filter((p) => p.id !== profileId);
  if (target.isDefault && updated.length > 0) {
    const firstEnabledIdx = updated.findIndex((p) => p.enabled !== false);
    const promoteIdx = firstEnabledIdx >= 0 ? firstEnabledIdx : 0;
    updated[promoteIdx] = { ...updated[promoteIdx], isDefault: true };
  }

  await persistProfilesList(updated);
  return getPlatformMetaConfig();
}
