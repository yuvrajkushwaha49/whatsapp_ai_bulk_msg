import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import logger from '../../utils/logger.js';

let chatTableVerified = false;

export async function ensureAiChatTable() {
  if (chatTableVerified || isUsingFallback()) return;
  try {
    await executeQuery(`
      CREATE TABLE IF NOT EXISTS ai_chat_messages (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        business_id BIGINT UNSIGNED NOT NULL,
        agent_id BIGINT UNSIGNED NOT NULL,
        user_id BIGINT UNSIGNED NULL,
        session_id VARCHAR(100) NULL,
        channel VARCHAR(40) DEFAULT 'dashboard',
        role ENUM('user', 'assistant', 'error') NOT NULL DEFAULT 'user',
        message TEXT NOT NULL,
        model_used VARCHAR(80) NULL,
        latency_ms INT UNSIGNED DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ai_chat_lookup (business_id, agent_id, created_at),
        INDEX idx_ai_chat_session (business_id, agent_id, session_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    chatTableVerified = true;
  } catch (err) {
    logger.warn(`[AiChatHistory] Could not verify ai_chat_messages table: ${err.message}`);
  }
}

export async function saveAiChatTurn({
  tenantId,
  agentId,
  userId = null,
  sessionId = null,
  channel = 'dashboard',
  userMessage,
  assistantReply,
  modelUsed = null,
  latencyMs = 0,
  isError = false
}) {
  if (!tenantId || !agentId) return;
  const cleanUserMsg = String(userMessage || '').trim();
  const cleanBotMsg = String(assistantReply || '').trim();
  const cleanChannel = String(channel || 'dashboard').slice(0, 40);
  const cleanSession = sessionId ? String(sessionId).slice(0, 100) : null;

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_chat_messages) store.ai_chat_messages = [];
    const now = new Date().toISOString();
    if (cleanUserMsg) {
      store.ai_chat_messages.push({
        id: Date.now(),
        business_id: Number(tenantId),
        agent_id: Number(agentId),
        user_id: userId ? Number(userId) : null,
        session_id: cleanSession,
        channel: cleanChannel,
        role: 'user',
        message: cleanUserMsg,
        model_used: null,
        latency_ms: 0,
        created_at: now
      });
    }
    if (cleanBotMsg) {
      store.ai_chat_messages.push({
        id: Date.now() + 1,
        business_id: Number(tenantId),
        agent_id: Number(agentId),
        user_id: userId ? Number(userId) : null,
        session_id: cleanSession,
        channel: cleanChannel,
        role: isError ? 'error' : 'assistant',
        message: cleanBotMsg,
        model_used: modelUsed || null,
        latency_ms: Number(latencyMs || 0),
        created_at: now
      });
    }
    saveMemoryStore();
    return;
  }

  await ensureAiChatTable();

  if (cleanUserMsg) {
    await executeQuery(
      `INSERT INTO ai_chat_messages (business_id, agent_id, user_id, session_id, channel, role, message, model_used, latency_ms)
       VALUES (?, ?, ?, ?, ?, 'user', ?, NULL, 0)`,
      [Number(tenantId), Number(agentId), userId ? Number(userId) : null, cleanSession, cleanChannel, cleanUserMsg]
    );
  }

  if (cleanBotMsg) {
    await executeQuery(
      `INSERT INTO ai_chat_messages (business_id, agent_id, user_id, session_id, channel, role, message, model_used, latency_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(tenantId),
        Number(agentId),
        userId ? Number(userId) : null,
        cleanSession,
        cleanChannel,
        isError ? 'error' : 'assistant',
        cleanBotMsg,
        modelUsed ? String(modelUsed).slice(0, 80) : null,
        Number(latencyMs || 0)
      ]
    );
  }
}

export async function listAiChatMessages({ tenantId, agentId, sessionId = null, limit = 100 }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const list = (store.ai_chat_messages || []).filter(
      (m) =>
        Number(m.business_id) === Number(tenantId) &&
        Number(m.agent_id) === Number(agentId) &&
        (!sessionId || m.session_id === sessionId)
    );
    return list.slice(-safeLimit);
  }

  await ensureAiChatTable();

  const params = [Number(tenantId), Number(agentId)];
  let sql = `
    SELECT id, business_id, agent_id, user_id, session_id, channel, role, message, model_used, latency_ms, created_at
    FROM ai_chat_messages
    WHERE business_id = ? AND agent_id = ?
  `;

  if (sessionId) {
    sql += ` AND session_id = ?`;
    params.push(String(sessionId));
  }

  sql += ` ORDER BY id DESC LIMIT ?`;
  params.push(safeLimit);

  const rows = await executeQuery(sql, params);
  return (rows || []).reverse();
}
