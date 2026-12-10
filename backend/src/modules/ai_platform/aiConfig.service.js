import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { encryptToken, decryptToken } from '../../utils/crypto.js';

const DEFAULT_CONFIG = {
  ai_enabled: true,
  active_provider: 'gemini',
  encrypted_api_key: null,
  light_model: process.env.GEMINI_LIGHT_MODEL || 'gemini-3.5-flash-lite',
  tool_model: process.env.GEMINI_TOOL_MODEL || 'gemini-3.5-flash-lite',
  reasoning_model: process.env.GEMINI_REASONING_MODEL || 'gemini-3.5-flash-lite',
  embedding_model: process.env.GEMINI_EMBED_MODEL || 'text-embedding-004',
  fallback_model: 'gemini-3.5-flash-lite',
  temperature: 0.2,
  max_output_tokens: 900,
  models_json: '[]'
};

function maskApiKey(rawKey) {
  if (!rawKey || rawKey.length < 8) return rawKey ? '****' : null;
  return `${rawKey.slice(0, 4)}...${rawKey.slice(-4)}`;
}

function isPlaceholderKey(key) {
  return !key || key === 'placeholder_gemini_key' || String(key).startsWith('placeholder');
}

function getEnvApiKey(provider) {
  if (provider === 'openai') return process.env.OPENAI_API_KEY || '';
  if (provider === 'anthropic') return process.env.ANTHROPIC_API_KEY || '';
  return process.env.GEMINI_API_KEY || '';
}

function parseModelsList(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function readRawRow() {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    return store.ai_platform_settings || { ...DEFAULT_CONFIG };
  }
  try {
    const rows = await executeQuery('SELECT * FROM ai_platform_settings WHERE id = 1 LIMIT 1');
    return rows?.[0] || { ...DEFAULT_CONFIG };
  } catch (err) {
    if (err?.code === 'ER_NO_SUCH_TABLE') return { ...DEFAULT_CONFIG };
    throw err;
  }
}

async function persistRow(next) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    store.ai_platform_settings = { ...next, updated_at: new Date().toISOString() };
    saveMemoryStore();
    return;
  }
  await executeQuery(
    `INSERT INTO ai_platform_settings
       (id, ai_enabled, active_provider, encrypted_api_key, light_model, tool_model, reasoning_model, embedding_model, fallback_model, temperature, max_output_tokens, models_json, updated_by)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       ai_enabled = VALUES(ai_enabled),
       active_provider = VALUES(active_provider),
       encrypted_api_key = VALUES(encrypted_api_key),
       light_model = VALUES(light_model),
       tool_model = VALUES(tool_model),
       reasoning_model = VALUES(reasoning_model),
       embedding_model = VALUES(embedding_model),
       fallback_model = VALUES(fallback_model),
       temperature = VALUES(temperature),
       max_output_tokens = VALUES(max_output_tokens),
       models_json = VALUES(models_json),
       updated_by = VALUES(updated_by)`,
    [
      next.ai_enabled ? 1 : 0,
      next.active_provider,
      next.encrypted_api_key,
      next.light_model,
      next.tool_model,
      next.reasoning_model,
      next.embedding_model,
      next.fallback_model,
      next.temperature,
      next.max_output_tokens,
      typeof next.models_json === 'string' ? next.models_json : JSON.stringify(next.models_json || []),
      next.updated_by || null
    ]
  );
}

function normalizeModelName(provider, model) {
  const m = String(model || '').trim();
  if (!m) return 'gemini-3.5-flash-lite';
  if ((provider || 'gemini') === 'gemini' && /^gemini-(1\.5|2\.5)-/i.test(m)) {
    return 'gemini-3.5-flash-lite';
  }
  return m;
}

function safeDecrypt(enc) {
  if (!enc) return '';
  try {
    return decryptToken(enc) || '';
  } catch {
    return '';
  }
}

/**
 * Backend-only runtime config including decrypted API keys (never send to frontend)
 */
export async function getRuntimeAiConfig() {
  const row = await readRawRow();
  const aiEnabled = row.ai_enabled === undefined ? true : Boolean(Number(row.ai_enabled));
  const rawModels = parseModelsList(row.models_json);

  // Decrypt enabled model profiles (default first)
  const enabledProfiles = rawModels
    .filter((m) => m && m.enabled !== false)
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0))
    .map((m) => ({
      id: m.id,
      name: m.name,
      provider: m.provider || 'gemini',
      model: normalizeModelName(m.provider, m.model),
      apiKey: safeDecrypt(m.encryptedApiKey) || getEnvApiKey(m.provider || 'gemini'),
      isDefault: Boolean(m.isDefault)
    }))
    .filter((m) => !isPlaceholderKey(m.apiKey));

  const primaryProfile = enabledProfiles.find((p) => p.isDefault) || enabledProfiles[0] || null;
  const provider = primaryProfile?.provider || row.active_provider || 'gemini';
  const dbKey = primaryProfile ? primaryProfile.apiKey : safeDecrypt(row.encrypted_api_key);
  const envKey = getEnvApiKey(provider);
  const effectiveKey = !isPlaceholderKey(dbKey) ? dbKey : (!isPlaceholderKey(envKey) ? envKey : '');
  const keySource = !isPlaceholderKey(dbKey) ? 'superadmin_db' : (!isPlaceholderKey(envKey) ? 'env' : 'none');

  return {
    aiEnabled,
    activeProvider: provider,
    apiKey: effectiveKey,
    keySource,
    lightModel: primaryProfile?.model || normalizeModelName(provider, row.light_model || DEFAULT_CONFIG.light_model),
    toolModel: primaryProfile?.model || normalizeModelName(provider, row.tool_model || DEFAULT_CONFIG.tool_model),
    reasoningModel: primaryProfile?.model || normalizeModelName(provider, row.reasoning_model || DEFAULT_CONFIG.reasoning_model),
    embeddingModel: row.embedding_model || DEFAULT_CONFIG.embedding_model,
    fallbackModel: normalizeModelName(provider, row.fallback_model || DEFAULT_CONFIG.fallback_model),
    temperature: Number(row.temperature ?? 0.2),
    maxOutputTokens: Number(row.max_output_tokens ?? 900),
    fallbackProfiles: enabledProfiles,
    rawModels
  };
}

/**
 * Safe non-secret summary for Super Admin UI & AI Agent Builder UI
 */
export async function getPublicAiConfigSummary() {
  const rt = await getRuntimeAiConfig();
  const primaryProfile = (rt.fallbackProfiles || []).find((p) => p.isDefault) || (rt.fallbackProfiles || [])[0] || null;
  const safeModels = (rt.rawModels || []).map((m) => {
    const dec = safeDecrypt(m.encryptedApiKey);
    const enabled = m.enabled !== false;
    return {
      id: m.id,
      name: m.name,
      provider: m.provider,
      model: normalizeModelName(m.provider, m.model),
      enabled,
      isDefault: Boolean(m.isDefault && enabled),
      isActive: Boolean(primaryProfile && primaryProfile.id === m.id),
      hasApiKey: Boolean(dec && !isPlaceholderKey(dec)),
      apiKeyMasked: dec ? maskApiKey(dec) : null,
      createdAt: m.createdAt || null
    };
  });

  const envGeminiKey = getEnvApiKey('gemini');
  const hasEnvKey = !isPlaceholderKey(envGeminiKey);

  return {
    aiEnabled: rt.aiEnabled,
    activeProvider: rt.activeProvider,
    activeProfileName: primaryProfile?.name || null,
    lightModel: rt.lightModel,
    toolModel: rt.toolModel,
    reasoningModel: rt.reasoningModel,
    embeddingModel: rt.embeddingModel,
    fallbackModel: rt.fallbackModel,
    temperature: rt.temperature,
    maxOutputTokens: rt.maxOutputTokens,
    hasApiKey: Boolean(rt.apiKey),
    apiKeyMasked: rt.apiKey ? maskApiKey(rt.apiKey) : null,
    keySource: rt.keySource,
    mode: !rt.aiEnabled ? 'disabled' : (rt.apiKey ? 'live' : 'offline_grounded'),
    models: safeModels,
    envDefault: {
      id: 'env_default',
      name: 'Server .env (Default)',
      provider: 'gemini',
      model: normalizeModelName('gemini', DEFAULT_CONFIG.tool_model),
      apiKeyMasked: hasEnvKey ? maskApiKey(envGeminiKey) : 'Not set',
      isEnvDefault: true,
      isActive: rt.keySource === 'env'
    }
  };
}

/**
 * Verify live connectivity with the selected AI provider, model, and API key
 */
export async function verifyAiProviderConnection({ provider, apiKey, model }) {
  const start = Date.now();
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey || isPlaceholderKey(cleanKey)) {
    return { ok: false, provider, model, error: 'No valid API key provided or configured.' };
  }

  try {
    if (provider === 'openai') {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cleanKey}` },
        body: JSON.stringify({
          model: model || 'gpt-4o-mini',
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Reply with OK' }]
        }),
        signal: AbortSignal.timeout(10000)
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          ok: false,
          provider,
          model,
          error: data?.error?.message || `OpenAI HTTP ${resp.status}`
        };
      }
      return { ok: true, provider, model, latencyMs: Date.now() - start };
    }

    if (provider === 'anthropic') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cleanKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: model || 'claude-3-5-haiku-latest',
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Reply with OK' }]
        }),
        signal: AbortSignal.timeout(10000)
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          ok: false,
          provider,
          model,
          error: data?.error?.message || `Anthropic HTTP ${resp.status}`
        };
      }
      return { ok: true, provider, model, latencyMs: Date.now() - start };
    }

    // Default: Google Gemini (@google/genai)
    const targetGeminiModel = normalizeModelName('gemini', model || 'gemini-3.5-flash-lite');
    const ai = new GoogleGenAI({ apiKey: cleanKey });
    const resp = await ai.models.generateContent({
      model: targetGeminiModel,
      contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
      config: { maxOutputTokens: 10, temperature: 0 }
    });
    if (!resp || typeof resp.text !== 'string') {
      return { ok: false, provider, model: targetGeminiModel, error: 'Empty response from Gemini API.' };
    }
    return { ok: true, provider, model: targetGeminiModel, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      provider,
      model,
      error: err?.message || 'AI API connection failed.'
    };
  }
}

/**
 * Super Admin only: Toggle global AI Platform ON/OFF
 */
export async function togglePlatformAi({ enabled, updatedBy = null }) {
  const existing = await readRawRow();
  const next = {
    ...DEFAULT_CONFIG,
    ...existing,
    id: 1,
    ai_enabled: Boolean(enabled),
    updated_by: updatedBy
  };
  await persistRow(next);
  return getPublicAiConfigSummary();
}

/**
 * Super Admin only: Add a new AI Model Profile (with live verification)
 */
export async function addAiModelProfile({
  name,
  provider = 'gemini',
  model,
  apiKey,
  enabled = true,
  isDefault = false,
  skipVerification = false,
  updatedBy = null
}) {
  const cleanModel = normalizeModelName(provider, model);
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey || isPlaceholderKey(cleanKey)) {
    const err = new Error('Valid API Key is required to add an AI model.');
    err.statusCode = 400;
    throw err;
  }

  let verification = { skipped: true, ok: true };
  if (!skipVerification) {
    verification = await verifyAiProviderConnection({
      provider,
      apiKey: cleanKey,
      model: cleanModel
    });
    if (!verification.ok) {
      const err = new Error(`AI API Verification Failed (${provider} / ${cleanModel}): ${verification.error}`);
      err.statusCode = 422;
      err.code = 'AI_API_VERIFICATION_FAILED';
      throw err;
    }
  }

  const existing = await readRawRow();
  const models = parseModelsList(existing.models_json);
  const makeDefault = Boolean(isDefault) && Boolean(enabled);
  if (makeDefault) {
    for (const m of models) m.isDefault = false;
  }

  models.push({
    id: `mdl_${crypto.randomBytes(6).toString('hex')}`,
    name: String(name || `${provider} (${cleanModel})`).trim(),
    provider,
    model: cleanModel,
    encryptedApiKey: encryptToken(cleanKey),
    enabled: Boolean(enabled),
    isDefault: makeDefault,
    createdAt: new Date().toISOString()
  });

  const next = {
    ...DEFAULT_CONFIG,
    ...existing,
    id: 1,
    models_json: JSON.stringify(models),
    updated_by: updatedBy
  };
  await persistRow(next);

  const summary = await getPublicAiConfigSummary();
  return { ...summary, verification };
}

/**
 * Super Admin only: Toggle or set default for an existing AI Model Profile
 */
export async function updateAiModelProfile({ profileId, enabled, isDefault, updatedBy = null }) {
  const existing = await readRawRow();
  const models = parseModelsList(existing.models_json);
  const target = models.find((m) => m.id === profileId);
  if (!target) {
    const err = new Error('AI model profile not found.');
    err.statusCode = 404;
    throw err;
  }

  if (typeof enabled === 'boolean') {
    target.enabled = enabled;
    if (!enabled) target.isDefault = false;
  }
  if (isDefault === true) {
    for (const m of models) m.isDefault = false;
    target.isDefault = true;
    target.enabled = true;
  }

  const next = {
    ...DEFAULT_CONFIG,
    ...existing,
    id: 1,
    models_json: JSON.stringify(models),
    updated_by: updatedBy
  };
  await persistRow(next);
  return getPublicAiConfigSummary();
}

/**
 * Super Admin only: Delete an AI Model Profile
 */
export async function deleteAiModelProfile({ profileId, updatedBy = null }) {
  const existing = await readRawRow();
  const models = parseModelsList(existing.models_json).filter((m) => m.id !== profileId);
  if (models.length > 0 && !models.some((m) => m.isDefault)) {
    models[0].isDefault = true;
  }
  const next = {
    ...DEFAULT_CONFIG,
    ...existing,
    id: 1,
    models_json: JSON.stringify(models),
    updated_by: updatedBy
  };
  await persistRow(next);
  return getPublicAiConfigSummary();
}

/**
 * Super Admin only: Update platform AI provider, models, and encrypted API key (with live verification)
 */
export async function updateSuperAdminAiConfig({
  aiEnabled,
  activeProvider,
  apiKey,
  clearApiKey = false,
  lightModel,
  toolModel,
  reasoningModel,
  embeddingModel,
  fallbackModel,
  temperature,
  maxOutputTokens,
  updatedBy = null,
  skipVerification = false
}) {
  const existing = await readRawRow();
  let encryptedApiKey = existing.encrypted_api_key || null;
  const targetProvider = activeProvider || existing.active_provider || 'gemini';
  const targetToolModel = normalizeModelName(targetProvider, toolModel || existing.tool_model || DEFAULT_CONFIG.tool_model);
  const targetLightModel = normalizeModelName(targetProvider, lightModel || existing.light_model || DEFAULT_CONFIG.light_model);
  const targetReasoningModel = normalizeModelName(targetProvider, reasoningModel || existing.reasoning_model || DEFAULT_CONFIG.reasoning_model);
  const targetFallbackModel = normalizeModelName(targetProvider, fallbackModel || existing.fallback_model || DEFAULT_CONFIG.fallback_model);

  let keyToVerify = '';
  if (clearApiKey) {
    encryptedApiKey = null;
  } else if (apiKey && String(apiKey).trim()) {
    keyToVerify = String(apiKey).trim();
    encryptedApiKey = encryptToken(keyToVerify);
  } else {
    const currentRt = await getRuntimeAiConfig();
    if (currentRt.activeProvider === targetProvider || !apiKey) {
      keyToVerify = currentRt.apiKey || getEnvApiKey(targetProvider);
    }
  }

  let verification = { skipped: true, ok: true };
  if (!clearApiKey && !skipVerification && keyToVerify && !isPlaceholderKey(keyToVerify)) {
    verification = await verifyAiProviderConnection({
      provider: targetProvider,
      apiKey: keyToVerify,
      model: targetToolModel
    });
    if (!verification.ok) {
      const err = new Error(`AI API Verification Failed (${targetProvider} / ${targetToolModel}): ${verification.error}`);
      err.statusCode = 422;
      err.code = 'AI_API_VERIFICATION_FAILED';
      throw err;
    }
  }

  const next = {
    id: 1,
    ai_enabled: aiEnabled !== undefined ? Boolean(aiEnabled) : (existing.ai_enabled === undefined ? true : Boolean(Number(existing.ai_enabled))),
    active_provider: targetProvider,
    encrypted_api_key: encryptedApiKey,
    light_model: targetLightModel,
    tool_model: targetToolModel,
    reasoning_model: targetReasoningModel,
    embedding_model: embeddingModel || existing.embedding_model || DEFAULT_CONFIG.embedding_model,
    fallback_model: targetFallbackModel,
    temperature: temperature !== undefined ? Number(temperature) : Number(existing.temperature ?? 0.2),
    max_output_tokens: maxOutputTokens !== undefined ? Number(maxOutputTokens) : Number(existing.max_output_tokens ?? 900),
    models_json: existing.models_json || '[]',
    updated_by: updatedBy
  };

  await persistRow(next);
  const summary = await getPublicAiConfigSummary();
  return { ...summary, verification };
}

export default {
  getRuntimeAiConfig,
  getPublicAiConfigSummary,
  verifyAiProviderConnection,
  togglePlatformAi,
  addAiModelProfile,
  updateAiModelProfile,
  deleteAiModelProfile,
  updateSuperAdminAiConfig
};
