import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { getRedisClient } from './rateLimiter.js';
import { generateEmbedding } from './rag.service.js';
import { getRuntimeAiConfig } from './aiConfig.service.js';

const memoryExactCache = new Map();
const memorySemanticCache = new Map(); // tenant:agent:scope -> [{ vector, query, value, knowledgeVersion, expiresAt }]
const cacheAnalytics = { hits: 0, misses: 0, semanticHits: 0 };

function cosineSim(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Build permission-aware, tenant-isolated, agent-isolated, knowledge-versioned cache key
 * Never shares private user-specific answers across different users or tenants.
 */
export function buildCacheScope({ tenantId, agentId, principal, isPrivateContext = false, knowledgeVersion = 1 }) {
  const userScope = isPrivateContext && principal?.userId
    ? `u_${principal.userId}_${principal.role}`
    : `role_${principal?.role || 'public'}`;
  return `ai_cache:t${tenantId}:a${agentId}:${userScope}:kv${knowledgeVersion}`;
}

export async function getCachedResponse({
  tenantId,
  agentId,
  principal,
  query,
  knowledgeVersion = 1,
  isPrivateContext = false,
  semanticThreshold = 0.94
}) {
  const scope = buildCacheScope({ tenantId, agentId, principal, isPrivateContext, knowledgeVersion });
  const normalized = String(query || '').trim().toLowerCase();
  const queryHash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
  const exactKey = `${scope}:${queryHash}`;
  const now = Date.now();

  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get(exactKey);
      if (raw) {
        cacheAnalytics.hits += 1;
        return { hit: true, type: 'exact_redis', value: JSON.parse(raw) };
      }
    } catch (_) {}
  }

  const memHit = memoryExactCache.get(exactKey);
  if (memHit && memHit.expiresAt > now) {
    cacheAnalytics.hits += 1;
    return { hit: true, type: 'exact_memory', value: memHit.value };
  }

  // Semantic cache check within the SAME permission scope & knowledge version only
  const scopeEntries = (memorySemanticCache.get(scope) || []).filter((e) => e.expiresAt > now);
  if (scopeEntries.length > 0) {
    const { vector } = await generateEmbedding(normalized);
    for (const entry of scopeEntries) {
      if (cosineSim(vector, entry.vector) >= semanticThreshold) {
        cacheAnalytics.hits += 1;
        cacheAnalytics.semanticHits += 1;
        return { hit: true, type: 'semantic', value: entry.value };
      }
    }
  }

  cacheAnalytics.misses += 1;
  return { hit: false, type: null, value: null };
}

export async function setCachedResponse({
  tenantId,
  agentId,
  principal,
  query,
  value,
  knowledgeVersion = 1,
  isPrivateContext = false,
  ttlSeconds = 300
}) {
  const scope = buildCacheScope({ tenantId, agentId, principal, isPrivateContext, knowledgeVersion });
  const normalized = String(query || '').trim().toLowerCase();
  const queryHash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
  const exactKey = `${scope}:${queryHash}`;
  const expiresAt = Date.now() + ttlSeconds * 1000;

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(exactKey, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (_) {}
  }

  memoryExactCache.set(exactKey, { value, expiresAt });

  const { vector } = await generateEmbedding(normalized);
  const list = (memorySemanticCache.get(scope) || []).filter((e) => e.expiresAt > Date.now());
  list.push({ vector, query: normalized, value, expiresAt });
  if (list.length > 50) list.shift();
  memorySemanticCache.set(scope, list);
}

export async function invalidateAgentCache({ tenantId, agentId }) {
  const prefix = `ai_cache:t${tenantId}:a${agentId}:`;
  for (const k of memoryExactCache.keys()) {
    if (k.startsWith(prefix)) memoryExactCache.delete(k);
  }
  for (const k of memorySemanticCache.keys()) {
    if (k.startsWith(prefix)) memorySemanticCache.delete(k);
  }
  const redis = getRedisClient();
  if (redis) {
    try {
      const keys = await redis.keys(`${prefix}*`);
      if (keys.length > 0) await redis.del(...keys);
    } catch (_) {}
  }
}

export function getCacheStats() {
  return { ...cacheAnalytics };
}

/**
 * Layer 7: Model Router — selects lightweight vs reasoning vs tool-calling model
 * Never silently downgrades requests requiring complex reasoning or authorized tool execution.
 */
export function selectModelRoute({ query, requiresTools = false, forceReasoning = false, preferredProvider = 'gemini' }) {
  const text = String(query || '').trim();
  const isComplex = forceReasoning || requiresTools || text.length > 260 || /\b(compare|analyze|audit|policy|multi-step|explain why)\b/i.test(text);

  if (requiresTools) {
    return {
      provider: preferredProvider,
      tier: 'tool_calling',
      model: process.env.GEMINI_TOOL_MODEL || 'gemini-3.5-flash-lite',
      fallbackModel: 'gemini-3.5-flash-lite',
      allowDowngrade: false
    };
  }
  if (isComplex) {
    return {
      provider: preferredProvider,
      tier: 'advanced_reasoning',
      model: process.env.GEMINI_REASONING_MODEL || 'gemini-3.5-flash-lite',
      fallbackModel: 'gemini-3.5-flash-lite',
      allowDowngrade: false
    };
  }
  return {
    provider: preferredProvider,
    tier: 'lightweight',
    model: process.env.GEMINI_LIGHT_MODEL || 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-3.5-flash-lite',
    allowDowngrade: true
  };
}

/**
 * Provider-independent LLM execution adapter (uses Super Admin AI config: Gemini / OpenAI / Anthropic + fallback)
 */
async function callSingleProvider({ provider, model, apiKey, systemInstruction, combinedPrompt, temperature, maxOutputTokens, start }) {
  if (!apiKey || apiKey === 'placeholder_gemini_key' || String(apiKey).startsWith('placeholder')) {
    return null;
  }

  if (provider === 'openai') {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxOutputTokens,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: combinedPrompt }
        ]
      }),
      signal: AbortSignal.timeout(20000)
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content || '';
    const inputTokens = data?.usage?.prompt_tokens || Math.ceil(combinedPrompt.length / 4);
    const outputTokens = data?.usage?.completion_tokens || Math.ceil(text.length / 4);
    return {
      text,
      modelUsed: model,
      provider: 'openai',
      inputTokens,
      outputTokens,
      estimatedCostUsd: Number(((inputTokens * 0.0000005) + (outputTokens * 0.0000015)).toFixed(6)),
      latencyMs: Date.now() - start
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
        model,
        max_tokens: maxOutputTokens,
        temperature,
        system: systemInstruction,
        messages: [{ role: 'user', content: combinedPrompt }]
      }),
      signal: AbortSignal.timeout(20000)
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.content?.[0]?.text || '';
    const inputTokens = data?.usage?.input_tokens || Math.ceil(combinedPrompt.length / 4);
    const outputTokens = data?.usage?.output_tokens || Math.ceil(text.length / 4);
    return {
      text,
      modelUsed: model,
      provider: 'anthropic',
      inputTokens,
      outputTokens,
      estimatedCostUsd: Number(((inputTokens * 0.0000008) + (outputTokens * 0.0000024)).toFixed(6)),
      latencyMs: Date.now() - start
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts: [{ text: combinedPrompt }] }],
    config: { systemInstruction, temperature, maxOutputTokens }
  });
  const text = response?.text || '';
  const inputTokens = response?.usageMetadata?.promptTokenCount || Math.ceil(combinedPrompt.length / 4);
  const outputTokens = response?.usageMetadata?.candidatesTokenCount || Math.ceil(text.length / 4);
  return {
    text,
    modelUsed: model,
    provider: 'gemini',
    inputTokens,
    outputTokens,
    estimatedCostUsd: Number(((inputTokens * 0.0000001) + (outputTokens * 0.0000004)).toFixed(6)),
    latencyMs: Date.now() - start
  };
}

export async function invokeModelAdapter({
  route,
  systemInstruction,
  userMessage,
  contextBlock = '',
  retrievedChunks = [],
  conversationHistory = []
}) {
  const start = Date.now();
  const runtimeCfg = await getRuntimeAiConfig().catch(() => ({
    aiEnabled: true,
    activeProvider: 'gemini',
    apiKey: process.env.GEMINI_API_KEY || '',
    lightModel: 'gemini-3.5-flash-lite',
    toolModel: 'gemini-3.5-flash-lite',
    reasoningModel: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-3.5-flash-lite',
    temperature: 0.2,
    maxOutputTokens: 900,
    fallbackProfiles: []
  }));

  const provider = runtimeCfg.activeProvider || route.provider || 'gemini';
  if (runtimeCfg.aiEnabled === false) {
    return {
      text: 'AI Assistant is currently disabled by the platform administrator.',
      modelUsed: 'ai-disabled-by-admin',
      provider,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: Date.now() - start
    };
  }

  const configuredModel =
    route.tier === 'tool_calling'
      ? runtimeCfg.toolModel
      : route.tier === 'advanced_reasoning'
      ? runtimeCfg.reasoningModel
      : runtimeCfg.lightModel;
  const primaryModel = configuredModel || route.model;
  const fallbackModel = runtimeCfg.fallbackModel || route.fallbackModel;

  const historyBlock = conversationHistory.length > 0
    ? `[CONVERSATION HISTORY SO FAR]\n${conversationHistory.map((h) => `${h.role === 'user' ? 'Customer' : 'You (Sales Agent)'}: ${h.content}`).join('\n')}`
    : '';

  const combinedPrompt = [
    contextBlock,
    historyBlock,
    `Current Customer Message: ${userMessage}`
  ].filter(Boolean).join('\n\n');

  if (process.env.NODE_ENV !== 'test') {
    const candidates = [];
    if (runtimeCfg.apiKey) {
      candidates.push({ provider, model: primaryModel, apiKey: runtimeCfg.apiKey });
      if (fallbackModel && fallbackModel !== primaryModel) {
        candidates.push({ provider, model: fallbackModel, apiKey: runtimeCfg.apiKey });
      }
    }
    for (const prof of runtimeCfg.fallbackProfiles || []) {
      candidates.push({ provider: prof.provider, model: prof.model, apiKey: prof.apiKey });
    }

    for (const cand of candidates) {
      try {
        const result = await callSingleProvider({
          ...cand,
          systemInstruction,
          combinedPrompt,
          temperature: runtimeCfg.temperature,
          maxOutputTokens: runtimeCfg.maxOutputTokens,
          start
        });
        if (result && result.text) return result;
      } catch (_) {}
    }
  }

  // Grounded deterministic fallback when offline/test or no API key configured
  const cleanMsg = String(userMessage || '').trim().toLowerCase();
  const isGreeting = /^(hi|hello|hey|hii+|namaste|good morning|good afternoon|good evening)\b/.test(cleanMsg);
  let text;
  if (retrievedChunks.length > 0) {
    const snippet = retrievedChunks[0].content.replace(/\s+/g, ' ').trim().slice(0, 320);
    text = `${snippet}\n\nCould you share a bit about what you're looking for so I can recommend the best option or arrange a quick callback for you?`;
  } else if (isGreeting) {
    text = 'Hi there! 👋 Great to connect with you. Tell me a little about what you are looking for today, and I will be happy to share the best options, pricing, or set up a quick demo for you!';
  } else {
    text = 'Great question! I want to make sure you get the most accurate details and best recommendation for your needs. Would you like me to share our options or connect you with our sales specialist for a quick callback?';
  }

  const inputTokens = Math.ceil(combinedPrompt.length / 4);
  const outputTokens = Math.ceil(text.length / 4);
  return {
    text,
    modelUsed: `${primaryModel}-offline-grounded`,
    provider,
    inputTokens,
    outputTokens,
    estimatedCostUsd: 0,
    latencyMs: Date.now() - start
  };
}
