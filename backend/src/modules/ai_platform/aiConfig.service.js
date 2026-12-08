import { GoogleGenAI } from '@google/genai';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { encryptToken, decryptToken } from '../../utils/crypto.js';

const DEFAULT_CONFIG = {
  active_provider: 'gemini',
  encrypted_api_key: null,
  light_model: process.env.GEMINI_LIGHT_MODEL || 'gemini-3.5-flash-lite',
  tool_model: process.env.GEMINI_TOOL_MODEL || 'gemini-3.5-flash-lite',
  reasoning_model: process.env.GEMINI_REASONING_MODEL || 'gemini-3.5-flash-lite',
  embedding_model: process.env.GEMINI_EMBED_MODEL || 'text-embedding-004',
  fallback_model: 'gemini-3.5-flash-lite',
  temperature: 0.2,
  max_output_tokens: 900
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

function normalizeModelName(provider, model) {
  const m = String(model || '').trim();
  if (!m) return 'gemini-3.5-flash-lite';
  if ((provider || 'gemini') === 'gemini' && /^gemini-(1\.5|2\.5)-/i.test(m)) {
    return 'gemini-3.5-flash-lite';
  }
  return m;
}

/**
 * Backend-only runtime config including decrypted API key (never send to frontend)
 */
export async function getRuntimeAiConfig() {
  const row = await readRawRow();
  const provider = row.active_provider || 'gemini';
  let dbKey = '';
  if (row.encrypted_api_key) {
    try {
      dbKey = decryptToken(row.encrypted_api_key) || '';
    } catch (_) {
      dbKey = '';
    }
  }
  const envKey = getEnvApiKey(provider);
  const effectiveKey = !isPlaceholderKey(dbKey) ? dbKey : (!isPlaceholderKey(envKey) ? envKey : '');
  const keySource = !isPlaceholderKey(dbKey) ? 'superadmin_db' : (!isPlaceholderKey(envKey) ? 'env' : 'none');

  return {
    activeProvider: provider,
    apiKey: effectiveKey,
    keySource,
    lightModel: normalizeModelName(provider, row.light_model || DEFAULT_CONFIG.light_model),
    toolModel: normalizeModelName(provider, row.tool_model || DEFAULT_CONFIG.tool_model),
    reasoningModel: normalizeModelName(provider, row.reasoning_model || DEFAULT_CONFIG.reasoning_model),
    embeddingModel: row.embedding_model || DEFAULT_CONFIG.embedding_model,
    fallbackModel: normalizeModelName(provider, row.fallback_model || DEFAULT_CONFIG.fallback_model),
    temperature: Number(row.temperature ?? 0.2),
    maxOutputTokens: Number(row.max_output_tokens ?? 900)
  };
}

/**
 * Safe non-secret summary for Super Admin UI & AI Agent Builder UI
 */
export async function getPublicAiConfigSummary() {
  const rt = await getRuntimeAiConfig();
  return {
    activeProvider: rt.activeProvider,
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
    mode: rt.apiKey ? 'live' : 'offline_grounded'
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
 * Super Admin only: Update platform AI provider, models, and encrypted API key (with live verification)
 */
export async function updateSuperAdminAiConfig({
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
    active_provider: targetProvider,
    encrypted_api_key: encryptedApiKey,
    light_model: targetLightModel,
    tool_model: targetToolModel,
    reasoning_model: targetReasoningModel,
    embedding_model: embeddingModel || existing.embedding_model || DEFAULT_CONFIG.embedding_model,
    fallback_model: targetFallbackModel,
    temperature: temperature !== undefined ? Number(temperature) : Number(existing.temperature ?? 0.2),
    max_output_tokens: maxOutputTokens !== undefined ? Number(maxOutputTokens) : Number(existing.max_output_tokens ?? 900),
    updated_by: updatedBy
  };

  if (isUsingFallback()) {
    const store = getMemoryStore();
    store.ai_platform_settings = { ...next, updated_at: new Date().toISOString() };
    saveMemoryStore();
  } else {
    await executeQuery(
      `INSERT INTO ai_platform_settings
         (id, active_provider, encrypted_api_key, light_model, tool_model, reasoning_model, embedding_model, fallback_model, temperature, max_output_tokens, updated_by)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         active_provider = VALUES(active_provider),
         encrypted_api_key = VALUES(encrypted_api_key),
         light_model = VALUES(light_model),
         tool_model = VALUES(tool_model),
         reasoning_model = VALUES(reasoning_model),
         embedding_model = VALUES(embedding_model),
         fallback_model = VALUES(fallback_model),
         temperature = VALUES(temperature),
         max_output_tokens = VALUES(max_output_tokens),
         updated_by = VALUES(updated_by)`,
      [
        next.active_provider,
        next.encrypted_api_key,
        next.light_model,
        next.tool_model,
        next.reasoning_model,
        next.embedding_model,
        next.fallback_model,
        next.temperature,
        next.max_output_tokens,
        next.updated_by
      ]
    );
  }

  const summary = await getPublicAiConfigSummary();
  return { ...summary, verification };
}

export default {
  getRuntimeAiConfig,
  getPublicAiConfigSummary,
  verifyAiProviderConnection,
  updateSuperAdminAiConfig
};
