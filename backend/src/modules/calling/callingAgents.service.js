import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { retrieveKnowledge } from '../ai_platform/rag.service.js';

function parseJson(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function normalizeCallAgent(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    business_id: Number(row.business_id),
    temperature: Number(row.temperature ?? 0.4),
    max_tokens: Number(row.max_tokens ?? 300),
    max_duration_sec: Number(row.max_duration_sec ?? 600),
    response_timeout_ms: Number(row.response_timeout_ms ?? 8000),
    silence_timeout_sec: Number(row.silence_timeout_sec ?? 12),
    barge_in_enabled: Boolean(row.barge_in_enabled ?? true),
    voice_settings: parseJson(row.voice_settings_json ?? row.voice_settings, {
      stability: 0.5,
      similarity: 0.75,
      speed: 1.0
    }),
    supported_languages: parseJson(row.supported_languages_json ?? row.supported_languages, ['en', 'hi', 'hinglish']),
    handover_rules: parseJson(row.handover_rules_json ?? row.handover_rules, {
      transferOnRequest: true,
      transferPhoneNumber: ''
    })
  };
}

export async function listCallAgents(businessId) {
  const numBizId = Number(businessId);
  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_agents) store.ai_call_agents = [];
    return store.ai_call_agents
      .filter((a) => Number(a.business_id) === numBizId && !a.deleted_at)
      .map(normalizeCallAgent)
      .sort((a, b) => Number(b.id) - Number(a.id));
  }

  const rows = await executeQuery(
    'SELECT * FROM ai_call_agents WHERE business_id = ? AND deleted_at IS NULL ORDER BY id DESC',
    [numBizId]
  );
  return (rows || []).map(normalizeCallAgent);
}

export async function getCallAgentById(businessId, agentId) {
  const numBizId = Number(businessId);
  const numAgentId = Number(agentId);
  if (isUsingFallback()) {
    const store = getMemoryStore();
    const row = (store.ai_call_agents || []).find(
      (a) => Number(a.id) === numAgentId && Number(a.business_id) === numBizId && !a.deleted_at
    );
    if (!row) {
      const err = new Error('AI Calling Agent not found.');
      err.statusCode = 404;
      throw err;
    }
    return normalizeCallAgent(row);
  }

  const rows = await executeQuery(
    'SELECT * FROM ai_call_agents WHERE id = ? AND business_id = ? AND deleted_at IS NULL LIMIT 1',
    [numAgentId, numBizId]
  );
  if (!rows || rows.length === 0) {
    const err = new Error('AI Calling Agent not found.');
    err.statusCode = 404;
    throw err;
  }
  return normalizeCallAgent(rows[0]);
}

export async function findCallAgentByPhoneNumber(phoneNumber) {
  const digits = String(phoneNumber || '').replace(/\D/g, '').slice(-10);
  if (!digits) return null;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const match = (store.ai_call_agents || []).find(
      (a) => !a.deleted_at && a.status === 'active' && String(a.assigned_phone_number || '').replace(/\D/g, '').endsWith(digits)
    );
    return normalizeCallAgent(match || null);
  }

  const rows = await executeQuery(
    `SELECT * FROM ai_call_agents
     WHERE deleted_at IS NULL AND status = 'active'
       AND REPLACE(REPLACE(REPLACE(COALESCE(assigned_phone_number, ''), '+', ''), ' ', ''), '-', '') LIKE ?
     ORDER BY id DESC LIMIT 1`,
    [`%${digits}`]
  );
  return normalizeCallAgent(rows?.[0] || null);
}

export async function createCallAgent(businessId, userId, payload = {}) {
  const numBizId = Number(businessId);
  const name = String(payload.name || '').trim();
  if (!name) {
    const err = new Error('Agent name is required.');
    err.statusCode = 400;
    throw err;
  }

  const voiceSettings = {
    stability: Number(payload.voice_settings?.stability ?? 0.5),
    similarity: Number(payload.voice_settings?.similarity ?? 0.75),
    speed: Number(payload.voice_settings?.speed ?? 1.0)
  };
  const supportedLanguages = Array.isArray(payload.supported_languages) && payload.supported_languages.length > 0
    ? payload.supported_languages
    : ['en', 'hi', 'hinglish'];
  const handoverRules = payload.handover_rules || { transferOnRequest: true, transferPhoneNumber: '' };

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_agents) store.ai_call_agents = [];
    const created = {
      id: Date.now(),
      business_id: numBizId,
      name,
      description: payload.description || '',
      avatar_url: payload.avatar_url || '',
      status: payload.status || 'active',
      purpose: payload.purpose || '',
      industry: payload.industry || 'general',
      assigned_phone_number: payload.assigned_phone_number || '',
      voice_provider: payload.voice_provider || 'elevenlabs',
      voice_id: payload.voice_id || '21m00Tcm4TlvDq8ikWAM',
      voice_name: payload.voice_name || 'Rachel',
      voice_settings_json: voiceSettings,
      language_mode: payload.language_mode || 'auto',
      supported_languages_json: supportedLanguages,
      llm_provider: payload.llm_provider || 'gemini',
      llm_model: payload.llm_model || 'gemini-2.5-flash',
      temperature: Number(payload.temperature ?? 0.4),
      max_tokens: Number(payload.max_tokens ?? 300),
      personality: payload.personality || 'sales',
      system_instructions: payload.system_instructions || '',
      greeting_text: payload.greeting_text || 'Hello! Thank you for calling. How can I help you today?',
      max_duration_sec: Number(payload.max_duration_sec ?? 600),
      response_timeout_ms: Number(payload.response_timeout_ms ?? 8000),
      silence_timeout_sec: Number(payload.silence_timeout_sec ?? 12),
      barge_in_enabled: payload.barge_in_enabled !== false,
      handover_rules_json: handoverRules,
      created_by: userId || null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    store.ai_call_agents.unshift(created);
    saveMemoryStore();
    return normalizeCallAgent(created);
  }

  const ins = await executeQuery(
    `INSERT INTO ai_call_agents (
       business_id, name, description, avatar_url, status, purpose, industry,
       assigned_phone_number, voice_provider, voice_id, voice_name, voice_settings_json,
       language_mode, supported_languages_json, llm_provider, llm_model, temperature, max_tokens,
       personality, system_instructions, greeting_text, max_duration_sec, response_timeout_ms,
       silence_timeout_sec, barge_in_enabled, handover_rules_json, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      numBizId,
      name,
      payload.description || null,
      payload.avatar_url || null,
      payload.status || 'active',
      payload.purpose || null,
      payload.industry || 'general',
      payload.assigned_phone_number || null,
      payload.voice_provider || 'elevenlabs',
      payload.voice_id || '21m00Tcm4TlvDq8ikWAM',
      payload.voice_name || 'Rachel',
      JSON.stringify(voiceSettings),
      payload.language_mode || 'auto',
      JSON.stringify(supportedLanguages),
      payload.llm_provider || 'gemini',
      payload.llm_model || 'gemini-2.5-flash',
      Number(payload.temperature ?? 0.4),
      Number(payload.max_tokens ?? 300),
      payload.personality || 'sales',
      payload.system_instructions || null,
      payload.greeting_text || 'Hello! Thank you for calling. How can I help you today?',
      Number(payload.max_duration_sec ?? 600),
      Number(payload.response_timeout_ms ?? 8000),
      Number(payload.silence_timeout_sec ?? 12),
      payload.barge_in_enabled !== false ? 1 : 0,
      JSON.stringify(handoverRules),
      userId || null
    ]
  );

  return getCallAgentById(numBizId, ins.insertId);
}

export async function updateCallAgent(businessId, agentId, payload = {}) {
  const existing = await getCallAgentById(businessId, agentId);
  const next = {
    name: payload.name !== undefined ? String(payload.name).trim() || existing.name : existing.name,
    description: payload.description !== undefined ? payload.description : existing.description,
    avatar_url: payload.avatar_url !== undefined ? payload.avatar_url : existing.avatar_url,
    status: payload.status !== undefined ? payload.status : existing.status,
    purpose: payload.purpose !== undefined ? payload.purpose : existing.purpose,
    industry: payload.industry !== undefined ? payload.industry : existing.industry,
    assigned_phone_number: payload.assigned_phone_number !== undefined ? payload.assigned_phone_number : existing.assigned_phone_number,
    voice_provider: payload.voice_provider !== undefined ? payload.voice_provider : existing.voice_provider,
    voice_id: payload.voice_id !== undefined ? payload.voice_id : existing.voice_id,
    voice_name: payload.voice_name !== undefined ? payload.voice_name : existing.voice_name,
    voice_settings: payload.voice_settings !== undefined ? payload.voice_settings : existing.voice_settings,
    language_mode: payload.language_mode !== undefined ? payload.language_mode : existing.language_mode,
    supported_languages: payload.supported_languages !== undefined ? payload.supported_languages : existing.supported_languages,
    llm_provider: payload.llm_provider !== undefined ? payload.llm_provider : existing.llm_provider,
    llm_model: payload.llm_model !== undefined ? payload.llm_model : existing.llm_model,
    temperature: payload.temperature !== undefined ? Number(payload.temperature) : existing.temperature,
    max_tokens: payload.max_tokens !== undefined ? Number(payload.max_tokens) : existing.max_tokens,
    personality: payload.personality !== undefined ? payload.personality : existing.personality,
    system_instructions: payload.system_instructions !== undefined ? payload.system_instructions : existing.system_instructions,
    greeting_text: payload.greeting_text !== undefined ? payload.greeting_text : existing.greeting_text,
    max_duration_sec: payload.max_duration_sec !== undefined ? Number(payload.max_duration_sec) : existing.max_duration_sec,
    response_timeout_ms: payload.response_timeout_ms !== undefined ? Number(payload.response_timeout_ms) : existing.response_timeout_ms,
    silence_timeout_sec: payload.silence_timeout_sec !== undefined ? Number(payload.silence_timeout_sec) : existing.silence_timeout_sec,
    barge_in_enabled: payload.barge_in_enabled !== undefined ? Boolean(payload.barge_in_enabled) : existing.barge_in_enabled,
    handover_rules: payload.handover_rules !== undefined ? payload.handover_rules : existing.handover_rules
  };

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const row = store.ai_call_agents.find((a) => Number(a.id) === Number(agentId) && Number(a.business_id) === Number(businessId));
    Object.assign(row, next, {
      voice_settings_json: next.voice_settings,
      supported_languages_json: next.supported_languages,
      handover_rules_json: next.handover_rules,
      updated_at: new Date().toISOString()
    });
    saveMemoryStore();
    return normalizeCallAgent(row);
  }

  await executeQuery(
    `UPDATE ai_call_agents SET
       name = ?, description = ?, avatar_url = ?, status = ?, purpose = ?, industry = ?,
       assigned_phone_number = ?, voice_provider = ?, voice_id = ?, voice_name = ?, voice_settings_json = ?,
       language_mode = ?, supported_languages_json = ?, llm_provider = ?, llm_model = ?, temperature = ?, max_tokens = ?,
       personality = ?, system_instructions = ?, greeting_text = ?, max_duration_sec = ?, response_timeout_ms = ?,
       silence_timeout_sec = ?, barge_in_enabled = ?, handover_rules_json = ?, updated_at = NOW()
     WHERE id = ? AND business_id = ?`,
    [
      next.name, next.description, next.avatar_url, next.status, next.purpose, next.industry,
      next.assigned_phone_number, next.voice_provider, next.voice_id, next.voice_name, JSON.stringify(next.voice_settings),
      next.language_mode, JSON.stringify(next.supported_languages), next.llm_provider, next.llm_model, next.temperature, next.max_tokens,
      next.personality, next.system_instructions, next.greeting_text, next.max_duration_sec, next.response_timeout_ms,
      next.silence_timeout_sec, next.barge_in_enabled ? 1 : 0, JSON.stringify(next.handover_rules),
      Number(agentId), Number(businessId)
    ]
  );

  return getCallAgentById(businessId, agentId);
}

export async function deleteCallAgent(businessId, agentId) {
  await getCallAgentById(businessId, agentId);
  if (isUsingFallback()) {
    const store = getMemoryStore();
    const row = store.ai_call_agents.find((a) => Number(a.id) === Number(agentId) && Number(a.business_id) === Number(businessId));
    if (row) row.deleted_at = new Date().toISOString();
    saveMemoryStore();
    return { deleted: true };
  }
  await executeQuery('UPDATE ai_call_agents SET deleted_at = NOW() WHERE id = ? AND business_id = ?', [
    Number(agentId),
    Number(businessId)
  ]);
  return { deleted: true };
}

export async function listCallAgentKnowledge(businessId, agentId) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_agent_knowledge) store.ai_call_agent_knowledge = [];
    return store.ai_call_agent_knowledge.filter(
      (k) => Number(k.business_id) === Number(businessId) && Number(k.agent_id) === Number(agentId)
    );
  }
  return executeQuery(
    'SELECT id, business_id, agent_id, title, source_type, source_url, LEFT(content, 400) as preview, chunk_count, status, created_at FROM ai_call_agent_knowledge WHERE business_id = ? AND agent_id = ? ORDER BY id DESC',
    [Number(businessId), Number(agentId)]
  );
}

export async function addCallAgentKnowledge(businessId, agentId, { title, sourceType = 'custom', sourceUrl = null, content }) {
  await getCallAgentById(businessId, agentId);
  const cleanTitle = String(title || 'Knowledge Source').trim().slice(0, 200);
  const cleanContent = String(content || '').trim();
  if (!cleanContent) {
    const err = new Error('Knowledge content cannot be empty.');
    err.statusCode = 400;
    throw err;
  }
  const chunkCount = Math.max(1, Math.ceil(cleanContent.length / 800));

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_agent_knowledge) store.ai_call_agent_knowledge = [];
    const rec = {
      id: Date.now(),
      business_id: Number(businessId),
      agent_id: Number(agentId),
      title: cleanTitle,
      source_type: sourceType,
      source_url: sourceUrl,
      content: cleanContent,
      chunk_count: chunkCount,
      status: 'ready',
      created_at: new Date().toISOString()
    };
    store.ai_call_agent_knowledge.unshift(rec);
    saveMemoryStore();
    return rec;
  }

  const ins = await executeQuery(
    `INSERT INTO ai_call_agent_knowledge (business_id, agent_id, title, source_type, source_url, content, chunk_count, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ready')`,
    [Number(businessId), Number(agentId), cleanTitle, sourceType, sourceUrl, cleanContent, chunkCount]
  );
  return { id: ins.insertId, title: cleanTitle, source_type: sourceType, chunk_count: chunkCount, status: 'ready' };
}

export async function deleteCallAgentKnowledge(businessId, agentId, knowledgeId) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    store.ai_call_agent_knowledge = (store.ai_call_agent_knowledge || []).filter(
      (k) => !(Number(k.id) === Number(knowledgeId) && Number(k.agent_id) === Number(agentId) && Number(k.business_id) === Number(businessId))
    );
    saveMemoryStore();
    return { deleted: true };
  }
  await executeQuery('DELETE FROM ai_call_agent_knowledge WHERE id = ? AND agent_id = ? AND business_id = ?', [
    Number(knowledgeId),
    Number(agentId),
    Number(businessId)
  ]);
  return { deleted: true };
}

/**
 * Retrieve relevant context for a calling agent (from agent-specific KB + shared business RAG)
 */
export async function getCallingAgentContext(businessId, agentId, queryText) {
  let agentChunks = [];
  if (isUsingFallback()) {
    const store = getMemoryStore();
    agentChunks = (store.ai_call_agent_knowledge || [])
      .filter((k) => Number(k.business_id) === Number(businessId) && Number(k.agent_id) === Number(agentId))
      .map((k) => `${k.title}: ${String(k.content || '').slice(0, 1200)}`);
  } else {
    const rows = await executeQuery(
      'SELECT title, content FROM ai_call_agent_knowledge WHERE business_id = ? AND agent_id = ? ORDER BY id DESC LIMIT 6',
      [Number(businessId), Number(agentId)]
    );
    agentChunks = (rows || []).map((r) => `${r.title}: ${String(r.content || '').slice(0, 1200)}`);
  }

  // Also check shared tenant RAG knowledge if available
  try {
    const rag = await retrieveKnowledge({ tenantId: businessId, agentId, query: queryText, limit: 2 });
    if (rag?.chunks?.length) {
      agentChunks.push(...rag.chunks.map((c) => `${c.sourceTitle}: ${c.content}`));
    }
  } catch (_) {}

  return agentChunks.join('\n\n').slice(0, 4500);
}
