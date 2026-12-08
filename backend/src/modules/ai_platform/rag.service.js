import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { assertSafeExternalUrl } from './ssrfGuard.js';

const QDRANT_URL = (process.env.QDRANT_URL || '').replace(/\/+$/, '');
const QDRANT_COLLECTION = process.env.QDRANT_COLLECTION || 'workians_ai_knowledge';

function ensureRagStores() {
  const store = getMemoryStore();
  if (!store.ai_knowledge_sources) store.ai_knowledge_sources = [];
  if (!store.ai_knowledge_vectors) store.ai_knowledge_vectors = [];
  return store;
}

/**
 * Deterministic local embedding fallback (64-dim normalized) when GEMINI_API_KEY is unavailable/test
 */
function deterministicEmbedding(text, dims = 64) {
  const vec = new Array(dims).fill(0);
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (const tok of tokens) {
    const hash = crypto.createHash('sha256').update(tok).digest();
    const idx = hash[0] % dims;
    const sign = (hash[1] % 2 === 0) ? 1 : -1;
    vec[idx] += sign * (1 + (hash[2] / 255));
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

/**
 * Gemini-compatible embedding adapter with safe fallback
 */
export async function generateEmbedding(text) {
  const apiKey = process.env.GEMINI_API_KEY || '';
  const isMock = !apiKey || apiKey === 'placeholder_gemini_key' || apiKey.startsWith('placeholder') || process.env.NODE_ENV === 'test';
  if (isMock) {
    return { vector: deterministicEmbedding(text), model: 'local-deterministic-64' };
  }
  try {
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.embedContent({
      model: process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004',
      contents: String(text || '')
    });
    const values = res?.embeddings?.[0]?.values || res?.embedding?.values;
    if (Array.isArray(values) && values.length > 0) {
      return { vector: values, model: process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004' };
    }
  } catch (_) {}
  return { vector: deterministicEmbedding(text), model: 'local-deterministic-64' };
}

function cosineSimilarity(a, b) {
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
 * Semantic chunking by headings & paragraph boundaries
 */
export function semanticChunkText(rawText, { maxChunkChars = 800 } = {}) {
  const sections = String(rawText || '').split(/\n(?=#{1,3}\s+)|\n{2,}/);
  const chunks = [];
  let buffer = '';

  for (const sec of sections) {
    const clean = sec.trim();
    if (!clean) continue;
    if ((buffer + '\n\n' + clean).length > maxChunkChars && buffer.length > 0) {
      chunks.push(buffer.trim());
      buffer = clean;
    } else {
      buffer = buffer ? `${buffer}\n\n${clean}` : clean;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

async function upsertToQdrant(points) {
  if (!QDRANT_URL || points.length === 0) return false;
  try {
    await fetch(`${QDRANT_URL}/collections/${QDRANT_COLLECTION}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vectors: { size: points[0].vector.length, distance: 'Cosine' } }),
      signal: AbortSignal.timeout(4000)
    }).catch(() => {});

    const res = await fetch(`${QDRANT_URL}/collections/${QDRANT_COLLECTION}/points?wait=true`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ points }),
      signal: AbortSignal.timeout(8000)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

async function deleteFromQdrantBySource({ tenantId, agentId, sourceId }) {
  if (!QDRANT_URL) return false;
  try {
    const res = await fetch(`${QDRANT_URL}/collections/${QDRANT_COLLECTION}/points/delete?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: {
          must: [
            { key: 'tenant_id', match: { value: Number(tenantId) } },
            { key: 'agent_id', match: { value: Number(agentId) } },
            { key: 'source_id', match: { value: Number(sourceId) } }
          ]
        }
      }),
      signal: AbortSignal.timeout(5000)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

/**
 * Ingest knowledge source (document, text, or SSRF-validated URL) with tenant_id + agent_id isolation
 */
export async function ingestKnowledgeSource({
  tenantId,
  agentId,
  title,
  sourceType = 'document',
  content = '',
  sourceUrl = null,
  isPrivate = false,
  onKnowledgeChanged = null
}) {
  if (!tenantId || !agentId) {
    const err = new Error('tenantId and agentId are mandatory for knowledge ingestion.');
    err.statusCode = 400;
    throw err;
  }

  let finalContent = String(content || '').trim();
  if (sourceUrl) {
    // Mandatory SSRF check before any outbound fetch
    await assertSafeExternalUrl(sourceUrl, { skipDnsLookup: process.env.NODE_ENV === 'test' });
    if (!finalContent) {
      const resp = await fetch(sourceUrl, { signal: AbortSignal.timeout(8000) });
      finalContent = await resp.text();
    }
  }

  if (!finalContent) {
    const err = new Error('Knowledge content is required.');
    err.statusCode = 400;
    throw err;
  }

  const store = ensureRagStores();
  const nowIso = new Date().toISOString();
  const sourceId = store.ai_knowledge_sources.length + 1;

  // Increment agent's knowledge_version to invalidate stale caches
  const agent = (store.ai_agents || []).find(
    (a) => Number(a.id) === Number(agentId) && Number(a.business_id) === Number(tenantId)
  );
  const nextKnowledgeVersion = agent ? Number(agent.knowledge_version || 1) + 1 : 1;
  if (agent) {
    agent.knowledge_version = nextKnowledgeVersion;
    agent.updated_at = nowIso;
  }

  const sourceRecord = {
    id: sourceId,
    business_id: Number(tenantId),
    agent_id: Number(agentId),
    title: String(title || 'Untitled Source').trim(),
    source_type: sourceType,
    source_url: sourceUrl,
    is_private: Boolean(isPrivate),
    knowledge_version: nextKnowledgeVersion,
    status: 'indexed',
    created_at: nowIso
  };
  store.ai_knowledge_sources.push(sourceRecord);

  const chunks = semanticChunkText(finalContent);
  const qdrantPoints = [];

  for (let idx = 0; idx < chunks.length; idx++) {
    const chunkText = chunks[idx];
    const { vector, model } = await generateEmbedding(chunkText);
    const pointId = `${tenantId}_${agentId}_${sourceId}_${idx}`;

    const vectorEntry = {
      id: pointId,
      tenant_id: Number(tenantId),
      agent_id: Number(agentId),
      source_id: sourceId,
      source_title: sourceRecord.title,
      source_type: sourceType,
      is_private: Boolean(isPrivate),
      knowledge_version: nextKnowledgeVersion,
      embedding_model: model,
      content: chunkText,
      vector,
      created_at: nowIso
    };
    store.ai_knowledge_vectors.push(vectorEntry);
    qdrantPoints.push({
      id: pointId,
      vector,
      payload: {
        tenant_id: Number(tenantId),
        agent_id: Number(agentId),
        source_id: sourceId,
        source_title: sourceRecord.title,
        source_type: sourceType,
        knowledge_version: nextKnowledgeVersion,
        content: chunkText
      }
    });
  }

  await upsertToQdrant(qdrantPoints);
  saveMemoryStore();

  if (typeof onKnowledgeChanged === 'function') {
    await onKnowledgeChanged({ tenantId, agentId, knowledgeVersion: nextKnowledgeVersion });
  }

  return { source: sourceRecord, chunkCount: chunks.length, knowledgeVersion: nextKnowledgeVersion };
}

/**
 * Delete a knowledge source and immediately remove its vectors from Qdrant & vector store
 */
export async function deleteKnowledgeSource({ tenantId, agentId, sourceId, onKnowledgeChanged = null }) {
  const store = ensureRagStores();
  const srcIdx = store.ai_knowledge_sources.findIndex(
    (s) => Number(s.id) === Number(sourceId) && Number(s.business_id) === Number(tenantId) && Number(s.agent_id) === Number(agentId)
  );
  if (srcIdx === -1) {
    const err = new Error('Knowledge source not found for this tenant and agent.');
    err.statusCode = 404;
    throw err;
  }

  store.ai_knowledge_sources.splice(srcIdx, 1);
  store.ai_knowledge_vectors = store.ai_knowledge_vectors.filter(
    (v) => !(Number(v.source_id) === Number(sourceId) && Number(v.tenant_id) === Number(tenantId) && Number(v.agent_id) === Number(agentId))
  );

  const agent = (store.ai_agents || []).find(
    (a) => Number(a.id) === Number(agentId) && Number(a.business_id) === Number(tenantId)
  );
  if (agent) {
    agent.knowledge_version = Number(agent.knowledge_version || 1) + 1;
    agent.updated_at = new Date().toISOString();
  }

  await deleteFromQdrantBySource({ tenantId, agentId, sourceId });
  saveMemoryStore();

  if (typeof onKnowledgeChanged === 'function') {
    await onKnowledgeChanged({ tenantId, agentId, knowledgeVersion: agent?.knowledge_version || 1 });
  }

  return { success: true, deletedSourceId: Number(sourceId) };
}

/**
 * Hybrid vector + lexical retrieval strictly filtered by tenant_id AND agent_id
 */
export async function retrieveKnowledge({
  tenantId,
  agentId,
  query,
  limit = 4,
  minConfidence = 0.25
}) {
  if (!tenantId || !agentId) {
    const err = new Error('Mandatory tenant_id and agent_id filters missing for vector search.');
    err.statusCode = 400;
    throw err;
  }

  const { vector: queryVec } = await generateEmbedding(query);
  const queryTerms = String(query || '').toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2);
  const store = ensureRagStores();

  // Mandatory tenant_id AND agent_id isolation filter
  const candidateVectors = store.ai_knowledge_vectors.filter(
    (v) => Number(v.tenant_id) === Number(tenantId) && Number(v.agent_id) === Number(agentId)
  );

  const scored = candidateVectors.map((v) => {
    const vecScore = cosineSimilarity(queryVec, v.vector);
    const lowerContent = v.content.toLowerCase();
    let keywordHits = 0;
    for (const term of queryTerms) {
      if (lowerContent.includes(term)) keywordHits += 1;
    }
    const lexicalScore = queryTerms.length > 0 ? keywordHits / queryTerms.length : 0;
    const confidence = Number((0.6 * Math.max(0, vecScore) + 0.4 * lexicalScore).toFixed(4));
    return {
      sourceId: v.source_id,
      sourceTitle: v.source_title,
      sourceType: v.source_type,
      content: v.content,
      confidence
    };
  });

  scored.sort((a, b) => b.confidence - a.confidence);
  let relevant = scored.filter((item) => item.confidence >= minConfidence).slice(0, limit);
  // If agent has indexed vectors for this tenant+agent but query is short/conversational,
  // still provide top candidate chunks as context so the live LLM can answer naturally.
  if (relevant.length === 0 && scored.length > 0) {
    relevant = scored.slice(0, limit);
  }
  const topConfidence = relevant[0]?.confidence || 0;

  return {
    chunks: relevant,
    sourceIds: Array.from(new Set(relevant.map((r) => r.sourceId))),
    topConfidence,
    hasReliableKnowledge: relevant.length > 0 && topConfidence >= minConfidence
  };
}
