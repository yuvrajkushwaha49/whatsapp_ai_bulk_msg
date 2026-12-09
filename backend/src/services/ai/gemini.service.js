import { GoogleGenAI } from '@google/genai';
import logger from '../../utils/logger.js';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { decryptToken } from '../../utils/crypto.js';

/**
 * Reusable Gemini Service
 * Handles official Google GenAI SDK calls, retry logic, timeouts,
 * token tracking, and error masking.
 */

// In-memory cache of dynamic settings from ai_settings table
let cachedSettings = null;
let lastSettingsFetch = 0;

export async function getAiSettings() {
  const now = Date.now();
  if (cachedSettings && now - lastSettingsFetch < 30000) {
    return cachedSettings;
  }
  if (isUsingFallback()) {
    const store = getMemoryStore();
    const settings = { ...(store.ai_settings || {}) };
    cachedSettings = settings;
    lastSettingsFetch = now;
    return settings;
  }
  try {
    const rows = await executeQuery('SELECT setting_key, setting_value FROM ai_settings');
    const settings = {};
    if (Array.isArray(rows)) {
      rows.forEach(r => {
        settings[r.setting_key] = r.setting_value;
      });
    }
    cachedSettings = settings;
    lastSettingsFetch = now;
    return settings;
  } catch (err) {
    logger.warn('[Gemini] Could not fetch ai_settings from DB, using env defaults:', err.message);
    return {};
  }
}

export async function setAiSetting(key, value) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_settings || typeof store.ai_settings !== 'object') {
      store.ai_settings = {};
    }
    store.ai_settings[key] = String(value);
    saveMemoryStore();
    clearSettingsCache();
    return;
  }
  await executeQuery(
    `INSERT INTO ai_settings (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
    [key, String(value)]
  );
  clearSettingsCache();
}

export async function deleteAiSetting(key) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (store.ai_settings && typeof store.ai_settings === 'object') {
      delete store.ai_settings[key];
      saveMemoryStore();
    }
    clearSettingsCache();
    return;
  }
  await executeQuery('DELETE FROM ai_settings WHERE setting_key = ?', [key]);
  clearSettingsCache();
}

export function clearSettingsCache() {
  cachedSettings = null;
  lastSettingsFetch = 0;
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

export function normalizeSupportModel(provider, model) {
  const m = String(model || '').trim();
  if (!m) {
    if (provider === 'openai') return 'gpt-4o-mini';
    if (provider === 'anthropic') return 'claude-3-5-haiku-latest';
    return 'gemini-3.5-flash-lite';
  }
  if ((provider || 'gemini') === 'gemini' && /^gemini-(1\.5|2\.5)-/i.test(m)) {
    return 'gemini-3.5-flash-lite';
  }
  return m;
}

function isPlaceholderKey(key) {
  return !key || key === 'placeholder_gemini_key' || String(key).startsWith('placeholder');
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
 * Get effective model configuration from DB or process.env
 */
export async function getModelConfig() {
  const dbSettings = await getAiSettings();
  const rawModels = parseModelsList(dbSettings.support_models_json);

  const enabledProfiles = rawModels
    .filter((m) => m && m.enabled !== false)
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0))
    .map((m) => {
      const provider = m.provider || 'gemini';
      return {
        id: m.id,
        name: m.name,
        provider,
        model: normalizeSupportModel(provider, m.model),
        apiKey: safeDecrypt(m.encryptedApiKey),
        isDefault: Boolean(m.isDefault)
      };
    })
    .filter((m) => !isPlaceholderKey(m.apiKey));

  const primaryProfile = enabledProfiles.find((p) => p.isDefault) || enabledProfiles[0] || null;
  const legacyDbKey = safeDecrypt(dbSettings.gemini_api_key_encrypted);
  const envKey = process.env.GEMINI_API_KEY || '';
  const fallbackGeminiKey = !isPlaceholderKey(legacyDbKey) ? legacyDbKey : (!isPlaceholderKey(envKey) ? envKey : '');

  const normalizedModel = primaryProfile
    ? primaryProfile.model
    : normalizeSupportModel('gemini', dbSettings.gemini_model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite');

  return {
    provider: primaryProfile?.provider || 'gemini',
    apiKey: primaryProfile?.apiKey || fallbackGeminiKey,
    model: normalizedModel,
    profiles: enabledProfiles,
    rawModels,
    temperature: parseFloat(dbSettings.ai_temperature || process.env.GEMINI_TEMPERATURE || '0.3'),
    maxTokens: parseInt(dbSettings.ai_max_tokens || process.env.AI_MAX_OUTPUT_TOKENS || '1000', 10),
    timeoutMs: parseInt(dbSettings.ai_request_timeout || process.env.AI_REQUEST_TIMEOUT || '30000', 10),
    chatEnabled: (dbSettings.ai_chat_enabled ?? process.env.AI_CHAT_ENABLED ?? 'true') === 'true'
  };
}

/**
 * Safe non-secret list of Support AI model profiles for Admin UI
 */
export async function getSupportModelProfiles() {
  const dbSettings = await getAiSettings();
  const rawModels = parseModelsList(dbSettings.support_models_json);
  return rawModels.map((m) => {
    const dec = safeDecrypt(m.encryptedApiKey);
    const masked = dec && dec.length >= 8 ? `${dec.slice(0, 4)}...${dec.slice(-4)}` : (dec ? '****' : null);
    const provider = m.provider || 'gemini';
    return {
      id: m.id,
      name: m.name,
      provider,
      model: normalizeSupportModel(provider, m.model),
      enabled: m.enabled !== false,
      isDefault: Boolean(m.isDefault),
      hasApiKey: Boolean(dec && !isPlaceholderKey(dec)),
      apiKeyMasked: masked,
      createdAt: m.createdAt || null
    };
  });
}

/**
 * Primary chat response generator
 * @param {Object} options
 * @param {string} options.systemInstruction
 * @param {Array<{role: string, content: string}>|string} options.contents
 * @param {string} [options.model]
 * @param {number} [options.temperature]
 * @param {number} [options.maxTokens]
 * @returns {Promise<{text: string, inputTokens: number, outputTokens: number, model: string, durationMs: number}>}
 */
async function callSingleProvider({ provider, apiKey, modelName, systemInstruction, contents, temperature, maxTokens, timeoutMs }) {
  const startTime = Date.now();
  const normalizedMessages = typeof contents === 'string'
    ? [{ role: 'user', content: contents }]
    : (Array.isArray(contents)
        ? contents.map((c) => ({
            role: c.role === 'assistant' ? 'assistant' : 'user',
            content: c.content || c.text || ''
          }))
        : []);

  if (provider === 'openai') {
    const messages = [
      ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
      ...normalizedMessages
    ];
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        temperature,
        max_tokens: maxTokens,
        messages
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `OpenAI HTTP ${resp.status}`);
    }
    const text = data?.choices?.[0]?.message?.content || '';
    return {
      text: String(text).trim(),
      inputTokens: data?.usage?.prompt_tokens || 0,
      outputTokens: data?.usage?.completion_tokens || 0,
      model: modelName,
      durationMs: Date.now() - startTime
    };
  }

  if (provider === 'anthropic') {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: modelName,
        system: systemInstruction || undefined,
        temperature,
        max_tokens: maxTokens,
        messages: normalizedMessages
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Anthropic HTTP ${resp.status}`);
    }
    const text = (data?.content || []).map((b) => b.text || '').join('');
    return {
      text: String(text).trim(),
      inputTokens: data?.usage?.input_tokens || 0,
      outputTokens: data?.usage?.output_tokens || 0,
      model: modelName,
      durationMs: Date.now() - startTime
    };
  }

  // Default: Google Gemini
  const ai = new GoogleGenAI({ apiKey });
  const formattedContents = normalizedMessages.map((c) => ({
    role: c.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: c.content }]
  }));

  const apiPromise = ai.models.generateContent({
    model: modelName,
    contents: formattedContents,
    config: {
      systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
      temperature,
      maxOutputTokens: maxTokens
    }
  });

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('AI request timed out after ' + timeoutMs + 'ms')), timeoutMs)
  );

  const response = await Promise.race([apiPromise, timeoutPromise]);
  const responseText = response.text || (response.candidates && response.candidates[0]?.content?.parts[0]?.text) || '';

  return {
    text: responseText.trim(),
    inputTokens: response.usageMetadata?.promptTokenCount || 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
    model: modelName,
    durationMs: Date.now() - startTime
  };
}

export async function generateChatResponse({
  systemInstruction,
  contents,
  model,
  temperature,
  maxTokens
}) {
  const config = await getModelConfig();

  if (!config.chatEnabled) {
    throw new Error('AI Chatbot service is currently disabled by administrator.');
  }

  const selectedModel = model || config.model;
  const effectiveTemp = temperature !== undefined ? temperature : config.temperature;
  const effectiveMaxTokens = maxTokens !== undefined ? maxTokens : config.maxTokens;
  const startTime = Date.now();

  const candidates = (config.profiles && config.profiles.length > 0)
    ? config.profiles.map((p) => ({
        provider: p.provider || 'gemini',
        modelName: model || p.model,
        apiKey: p.apiKey
      }))
    : (!isPlaceholderKey(config.apiKey)
        ? [{ provider: config.provider || 'gemini', modelName: selectedModel, apiKey: config.apiKey }]
        : []);

  if (candidates.length === 0) {
    logger.warn('[Gemini] No valid GEMINI_API_KEY detected. Using grounded documentation fallback synthesizer.');
    return synthesizeMockResponse({ systemInstruction, contents, model: selectedModel, startTime });
  }

  let lastError = null;
  for (const cand of candidates) {
    let attempts = 0;
    const maxRetries = 1;
    while (attempts <= maxRetries) {
      attempts++;
      try {
        return await callSingleProvider({
          provider: cand.provider,
          apiKey: cand.apiKey,
          modelName: cand.modelName,
          systemInstruction,
          contents,
          temperature: effectiveTemp,
          maxTokens: effectiveMaxTokens,
          timeoutMs: config.timeoutMs
        });
      } catch (err) {
        lastError = err;
        logger.error(`[SupportAI:${cand.provider}:${cand.modelName}] Attempt ${attempts} failed:`, err.message);
        const isTransient = err.message?.includes('429') || err.message?.includes('503') || err.message?.includes('ResourceExhausted');
        if (isTransient && attempts <= maxRetries) {
          await new Promise(r => setTimeout(r, 800 * attempts));
          continue;
        }
        break;
      }
    }
  }

  logger.warn('[SupportAI] All live model candidates failed, falling back to grounded synthesizer:', lastError?.message);
  return synthesizeMockResponse({ systemInstruction, contents, model: selectedModel, startTime, error: lastError });
}

/**
 * Intelligent fallback synthesizer that grounds answers using retrieved knowledge chunks
 * when Gemini API key is not configured or temporary API failure occurs.
 */
function synthesizeMockResponse({ systemInstruction, contents, model, startTime, error }) {
  const durationMs = Date.now() - startTime;
  let userQuery = '';
  if (typeof contents === 'string') {
    userQuery = contents;
  } else if (Array.isArray(contents) && contents.length > 0) {
    const lastUser = [...contents].reverse().find(c => c.role === 'user');
    userQuery = lastUser?.content || lastUser?.text || '';
  }

  // Extract grounding context from systemInstruction if present
  let docContext = '';
  if (systemInstruction && systemInstruction.includes('Approved Knowledge Base Documentation:')) {
    docContext = systemInstruction.split('Approved Knowledge Base Documentation:')[1] || '';
  }

  if (docContext && docContext.trim().length > 50) {
    // Generate grounded clean summary based on retrieved knowledge base content
    return {
      text: formatGroundedAnswer(userQuery, docContext),
      inputTokens: Math.round((systemInstruction?.length || 500) / 4),
      outputTokens: 180,
      model: `${model} (grounded-kb)`,
      durationMs
    };
  }

  return {
    text: "I'm unable to provide a confirmed answer to this question from our current documentation. Please contact our human support team for further assistance.",
    inputTokens: 0,
    outputTokens: 25,
    model: `${model} (fallback)`,
    durationMs
  };
}

/**
 * Helper to produce formatted markdown answers from verified knowledge base context
 */
function formatGroundedAnswer(query, docSnippet) {
  // Clean markdown snippet of system delimiters
  const cleanSnippet = docSnippet
    .replace(/---/g, '')
    .replace(/\[Source: [^\]]+\]/g, '')
    .trim();

  // Return clean, well-structured answer
  return `${cleanSnippet.slice(0, 1200)}

---
*💡 Note: This information is retrieved directly from our verified WhatsApp SaaS Platform documentation.*`;
}

export default {
  getAiSettings,
  setAiSetting,
  deleteAiSetting,
  clearSettingsCache,
  getModelConfig,
  getSupportModelProfiles,
  normalizeSupportModel,
  generateChatResponse
};
