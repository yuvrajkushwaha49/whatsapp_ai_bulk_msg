import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { encryptToken, decryptToken } from '../../utils/crypto.js';

export async function getCallingProviderConfig(businessId, includeSecrets = false) {
  const numBizId = Number(businessId);
  let row = null;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_provider_configs) store.ai_call_provider_configs = [];
    row = store.ai_call_provider_configs.find((c) => Number(c.business_id) === numBizId) || null;
  } else {
    const rows = await executeQuery(
      'SELECT * FROM ai_call_provider_configs WHERE business_id = ? LIMIT 1',
      [numBizId]
    );
    row = rows?.[0] || null;
  }

  const exotelApiKey = decryptToken(row?.exotel_api_key_enc) || process.env.EXOTEL_API_KEY || '';
  const exotelApiToken = decryptToken(row?.exotel_api_token_enc) || process.env.EXOTEL_API_TOKEN || '';
  const exotelWebhookSecret = decryptToken(row?.exotel_webhook_secret_enc) || process.env.EXOTEL_WEBHOOK_SECRET || '';
  const elevenlabsApiKey = decryptToken(row?.elevenlabs_api_key_enc) || process.env.ELEVENLABS_API_KEY || '';

  const base = {
    businessId: numBizId,
    exotelAccountSid: row?.exotel_account_sid || process.env.EXOTEL_ACCOUNT_SID || '',
    exotelSubdomain: row?.exotel_subdomain || process.env.EXOTEL_SUBDOMAIN || 'api.exotel.com',
    exotelCallerId: row?.exotel_caller_id || process.env.EXOTEL_CALLER_ID || '',
    exotelAppId: row?.exotel_app_id || process.env.EXOTEL_APP_ID || '',
    defaultLlmProvider: row?.default_llm_provider || process.env.AI_PROVIDER || 'gemini',
    defaultLlmModel: row?.default_llm_model || 'gemini-2.5-flash',
    maxConcurrentCalls: Number(row?.max_concurrent_calls || 5),
    isActive: row ? Boolean(row.is_active) : true,
    hasExotelApiKey: Boolean(exotelApiKey),
    hasExotelApiToken: Boolean(exotelApiToken),
    hasExotelWebhookSecret: Boolean(exotelWebhookSecret),
    hasElevenlabsApiKey: Boolean(elevenlabsApiKey)
  };

  if (includeSecrets) {
    return {
      ...base,
      exotelApiKey,
      exotelApiToken,
      exotelWebhookSecret,
      elevenlabsApiKey
    };
  }

  return base;
}

export async function upsertCallingProviderConfig(businessId, payload = {}) {
  const numBizId = Number(businessId);
  const existing = await getCallingProviderConfig(numBizId, true);

  const sid = payload.exotelAccountSid !== undefined ? String(payload.exotelAccountSid || '').trim() : existing.exotelAccountSid;
  const subdomain = payload.exotelSubdomain !== undefined ? String(payload.exotelSubdomain || 'api.exotel.com').trim() : existing.exotelSubdomain;
  const callerId = payload.exotelCallerId !== undefined ? String(payload.exotelCallerId || '').trim() : existing.exotelCallerId;
  const appId = payload.exotelAppId !== undefined ? String(payload.exotelAppId || '').trim() : existing.exotelAppId;
  const llmProvider = payload.defaultLlmProvider !== undefined ? String(payload.defaultLlmProvider || 'gemini').trim() : existing.defaultLlmProvider;
  const llmModel = payload.defaultLlmModel !== undefined ? String(payload.defaultLlmModel || 'gemini-2.5-flash').trim() : existing.defaultLlmModel;
  const maxConcurrent = payload.maxConcurrentCalls !== undefined ? Math.min(50, Math.max(1, Number(payload.maxConcurrentCalls) || 5)) : existing.maxConcurrentCalls;

  const apiKeyPlain = payload.exotelApiKey ? String(payload.exotelApiKey).trim() : existing.exotelApiKey;
  const apiTokenPlain = payload.exotelApiToken ? String(payload.exotelApiToken).trim() : existing.exotelApiToken;
  const webhookSecretPlain = payload.exotelWebhookSecret ? String(payload.exotelWebhookSecret).trim() : existing.exotelWebhookSecret;
  const elevenKeyPlain = payload.elevenlabsApiKey ? String(payload.elevenlabsApiKey).trim() : existing.elevenlabsApiKey;

  const apiKeyEnc = apiKeyPlain ? encryptToken(apiKeyPlain) : null;
  const apiTokenEnc = apiTokenPlain ? encryptToken(apiTokenPlain) : null;
  const webhookSecretEnc = webhookSecretPlain ? encryptToken(webhookSecretPlain) : null;
  const elevenKeyEnc = elevenKeyPlain ? encryptToken(elevenKeyPlain) : null;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_provider_configs) store.ai_call_provider_configs = [];
    const idx = store.ai_call_provider_configs.findIndex((c) => Number(c.business_id) === numBizId);
    const record = {
      business_id: numBizId,
      exotel_account_sid: sid,
      exotel_api_key_enc: apiKeyEnc,
      exotel_api_token_enc: apiTokenEnc,
      exotel_subdomain: subdomain,
      exotel_caller_id: callerId,
      exotel_app_id: appId,
      exotel_webhook_secret_enc: webhookSecretEnc,
      elevenlabs_api_key_enc: elevenKeyEnc,
      default_llm_provider: llmProvider,
      default_llm_model: llmModel,
      max_concurrent_calls: maxConcurrent,
      is_active: true,
      updated_at: new Date().toISOString()
    };
    if (idx >= 0) store.ai_call_provider_configs[idx] = record;
    else store.ai_call_provider_configs.push(record);
    saveMemoryStore();
  } else {
    await executeQuery(
      `INSERT INTO ai_call_provider_configs (
         business_id, exotel_account_sid, exotel_api_key_enc, exotel_api_token_enc,
         exotel_subdomain, exotel_caller_id, exotel_app_id, exotel_webhook_secret_enc,
         elevenlabs_api_key_enc, default_llm_provider, default_llm_model, max_concurrent_calls, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         exotel_account_sid = VALUES(exotel_account_sid),
         exotel_api_key_enc = VALUES(exotel_api_key_enc),
         exotel_api_token_enc = VALUES(exotel_api_token_enc),
         exotel_subdomain = VALUES(exotel_subdomain),
         exotel_caller_id = VALUES(exotel_caller_id),
         exotel_app_id = VALUES(exotel_app_id),
         exotel_webhook_secret_enc = VALUES(exotel_webhook_secret_enc),
         elevenlabs_api_key_enc = VALUES(elevenlabs_api_key_enc),
         default_llm_provider = VALUES(default_llm_provider),
         default_llm_model = VALUES(default_llm_model),
         max_concurrent_calls = VALUES(max_concurrent_calls),
         updated_at = NOW()`,
      [
        numBizId,
        sid || null,
        apiKeyEnc,
        apiTokenEnc,
        subdomain || 'api.exotel.com',
        callerId || null,
        appId || null,
        webhookSecretEnc,
        elevenKeyEnc,
        llmProvider || 'gemini',
        llmModel || 'gemini-2.5-flash',
        maxConcurrent
      ]
    );
  }

  return getCallingProviderConfig(numBizId, false);
}
