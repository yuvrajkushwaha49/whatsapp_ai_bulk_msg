import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { getCallingProviderConfig } from './callingConfig.service.js';
import { getCallAgentById, findCallAgentByPhoneNumber } from './callingAgents.service.js';
import { initiateExotelCall, hangupExotelCall, normalizeCallPhone } from './exotel.service.js';
import { resolveOrCreateCallContact, syncCallToCrm } from './callingCrm.service.js';
import { getActiveCallSessionsCount, getActiveSessionByCallId } from './callingConversation.service.js';
import { emitToTenant } from '../../socket.js';
import logger from '../../utils/logger.js';

export async function startSingleOutboundCall({
  businessId,
  agentId,
  toNumber,
  contactId = null,
  leadId = null,
  contactName = null,
  campaignId = null,
  publicBaseUrl = ''
}) {
  const numBizId = Number(businessId);
  const agent = await getCallAgentById(numBizId, agentId);
  const cfg = await getCallingProviderConfig(numBizId, true);

  const activeCount = getActiveCallSessionsCount(numBizId);
  if (activeCount >= (cfg.maxConcurrentCalls || 5)) {
    const err = new Error(`Concurrent call limit reached (${activeCount}/${cfg.maxConcurrentCalls}).`);
    err.statusCode = 429;
    throw err;
  }

  const normalizedTo = normalizeCallPhone(toNumber);
  if (!normalizedTo) {
    const err = new Error('Valid destination phone number is required.');
    err.statusCode = 400;
    throw err;
  }

  const resolvedCrm = await resolveOrCreateCallContact({
    businessId: numBizId,
    phone: normalizedTo,
    name: contactName
  });

  const finalContactId = contactId || resolvedCrm.contactId || null;
  const finalLeadId = leadId || resolvedCrm.leadId || null;

  let callId = Date.now();
  if (!isUsingFallback()) {
    const ins = await executeQuery(
      `INSERT INTO ai_calls (
         business_id, agent_id, campaign_id, contact_id, lead_id,
         direction, from_number, to_number, status, started_at
       ) VALUES (?, ?, ?, ?, ?, 'outbound', ?, ?, 'initiated', NOW())`,
      [
        numBizId,
        agent.id,
        campaignId || null,
        finalContactId,
        finalLeadId,
        cfg.exotelCallerId || agent.assigned_phone_number || null,
        normalizedTo
      ]
    );
    callId = ins.insertId;
  } else {
    const store = getMemoryStore();
    if (!store.ai_calls) store.ai_calls = [];
    store.ai_calls.unshift({
      id: callId,
      business_id: numBizId,
      agent_id: agent.id,
      campaign_id: campaignId || null,
      contact_id: finalContactId,
      lead_id: finalLeadId,
      direction: 'outbound',
      from_number: cfg.exotelCallerId || agent.assigned_phone_number || null,
      to_number: normalizedTo,
      status: 'initiated',
      duration_sec: 0,
      started_at: new Date().toISOString(),
      created_at: new Date().toISOString()
    });
    saveMemoryStore();
  }

  const statusCallbackUrl = publicBaseUrl
    ? `${publicBaseUrl.replace(/\/+$/, '')}/api/calling/webhooks/exotel/status`
    : '';

  try {
    const exotelRes = await initiateExotelCall({
      config: cfg,
      toNumber: normalizedTo,
      callerId: agent.assigned_phone_number || cfg.exotelCallerId,
      customField: JSON.stringify({ businessId: numBizId, agentId: agent.id, callId }),
      statusCallbackUrl
    });

    if (!isUsingFallback()) {
      await executeQuery('UPDATE ai_calls SET exotel_call_sid = ?, status = ? WHERE id = ?', [
        exotelRes.exotelCallSid,
        exotelRes.status || 'ringing',
        callId
      ]);
    }
    emitToTenant(numBizId, 'calling:call_updated', { callId, status: exotelRes.status || 'ringing', toNumber: normalizedTo });
    return getCallDetail(numBizId, callId);
  } catch (err) {
    if (!isUsingFallback()) {
      await executeQuery("UPDATE ai_calls SET status = 'failed', failure_reason = ?, ended_at = NOW() WHERE id = ?", [
        String(err.message || 'Exotel dispatch failed').slice(0, 290),
        callId
      ]);
    }
    throw err;
  }
}

export async function handleExotelInboundWebhook(payload = {}) {
  const callSid = payload.CallSid || payload.call_sid || null;
  const fromNumber = payload.From || payload.CallFrom || '';
  const toNumber = payload.To || payload.CallTo || payload.DialWhomNumber || '';

  const agent = await findCallAgentByPhoneNumber(toNumber);
  if (!agent) {
    logger.warn(`[ExotelWebhook] No active AI Calling Agent mapped to number ${toNumber}`);
    return { matched: false };
  }

  const crm = await resolveOrCreateCallContact({
    businessId: agent.business_id,
    phone: fromNumber
  });

  const ins = await executeQuery(
    `INSERT INTO ai_calls (
       business_id, agent_id, contact_id, lead_id, exotel_call_sid,
       direction, from_number, to_number, status, started_at, answered_at
     ) VALUES (?, ?, ?, ?, ?, 'inbound', ?, ?, 'in_progress', NOW(), NOW())`,
    [agent.business_id, agent.id, crm.contactId, crm.leadId, callSid, fromNumber, toNumber]
  );

  emitToTenant(agent.business_id, 'calling:call_updated', {
    callId: ins.insertId,
    status: 'in_progress',
    direction: 'inbound',
    fromNumber
  });

  return {
    matched: true,
    callId: ins.insertId,
    businessId: agent.business_id,
    agentId: agent.id
  };
}

export async function handleExotelStatusWebhook(payload = {}) {
  const callSid = payload.CallSid || payload.call_sid;
  const rawStatus = String(payload.Status || payload.CallStatus || '').toLowerCase();
  const duration = Number(payload.DialCallDuration || payload.Duration || payload.CallDuration || 0);
  const recordingUrl = payload.RecordingUrl || null;

  if (!callSid) return { updated: false };

  const statusMap = {
    'in-progress': 'in_progress',
    answered: 'in_progress',
    ringing: 'ringing',
    completed: 'completed',
    failed: 'failed',
    busy: 'busy',
    'no-answer': 'no_answer',
    canceled: 'canceled'
  };
  const mappedStatus = statusMap[rawStatus] || 'completed';

  const rows = await executeQuery('SELECT id, business_id FROM ai_calls WHERE exotel_call_sid = ? LIMIT 1', [callSid]);
  const callRow = rows?.[0];
  if (!callRow) return { updated: false };

  await executeQuery(
    `UPDATE ai_calls SET
       status = ?,
       duration_sec = GREATEST(duration_sec, ?),
       recording_url = COALESCE(?, recording_url),
       ended_at = IF(? IN ('completed','failed','busy','no_answer','canceled'), NOW(), ended_at)
     WHERE id = ?`,
    [mappedStatus, duration, recordingUrl, mappedStatus, callRow.id]
  );

  emitToTenant(callRow.business_id, 'calling:call_updated', {
    callId: callRow.id,
    status: mappedStatus,
    durationSec: duration,
    recordingUrl
  });

  return { updated: true, callId: callRow.id, status: mappedStatus };
}

export async function listCalls(businessId, { status = 'ALL', direction = 'ALL', search = '', limit = 50 } = {}) {
  const numBizId = Number(businessId);
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  if (isUsingFallback()) {
    const store = getMemoryStore();
    return (store.ai_calls || []).filter((c) => Number(c.business_id) === numBizId).slice(0, safeLimit);
  }

  let sql = `
    SELECT c.*, a.name as agent_name,
           ct.name as contact_name, ct.email as contact_email
    FROM ai_calls c
    LEFT JOIN ai_call_agents a ON a.id = c.agent_id
    LEFT JOIN contacts ct ON ct.id = c.contact_id
    WHERE c.business_id = ?
  `;
  const params = [numBizId];

  if (status && status !== 'ALL') {
    sql += ' AND c.status = ?';
    params.push(status);
  }
  if (direction && direction !== 'ALL') {
    sql += ' AND c.direction = ?';
    params.push(direction);
  }
  if (search && search.trim()) {
    sql += ' AND (c.to_number LIKE ? OR c.from_number LIKE ? OR ct.name LIKE ?)';
    const w = `%${search.trim()}%`;
    params.push(w, w, w);
  }

  sql += ' ORDER BY c.id DESC LIMIT ?';
  params.push(safeLimit);

  return executeQuery(sql, params);
}

export async function getCallDetail(businessId, callId) {
  const numBizId = Number(businessId);
  const numCallId = Number(callId);

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const call = (store.ai_calls || []).find((c) => Number(c.id) === numCallId && Number(c.business_id) === numBizId);
    if (!call) {
      const err = new Error('Call record not found.');
      err.statusCode = 404;
      throw err;
    }
    const transcripts = (store.ai_call_transcripts || []).filter((t) => Number(t.call_id) === numCallId);
    return { call, transcripts, extraction: null };
  }

  const rows = await executeQuery(
    `SELECT c.*, a.name as agent_name, ct.name as contact_name, ct.email as contact_email
     FROM ai_calls c
     LEFT JOIN ai_call_agents a ON a.id = c.agent_id
     LEFT JOIN contacts ct ON ct.id = c.contact_id
     WHERE c.id = ? AND c.business_id = ? LIMIT 1`,
    [numCallId, numBizId]
  );
  if (!rows || rows.length === 0) {
    const err = new Error('Call record not found.');
    err.statusCode = 404;
    throw err;
  }

  const transcripts = await executeQuery(
    'SELECT * FROM ai_call_transcripts WHERE call_id = ? AND business_id = ? ORDER BY id ASC',
    [numCallId, numBizId]
  );
  const extRows = await executeQuery(
    'SELECT * FROM ai_call_extractions WHERE call_id = ? AND business_id = ? LIMIT 1',
    [numCallId, numBizId]
  );

  return {
    call: rows[0],
    transcripts: transcripts || [],
    extraction: extRows?.[0] || null
  };
}

export async function hangupCallById(businessId, callId) {
  const detail = await getCallDetail(businessId, callId);
  const activeSess = getActiveSessionByCallId(callId);
  if (activeSess) {
    await activeSess.endSession('manual_hangup');
  }

  if (detail.call.exotel_call_sid) {
    const cfg = await getCallingProviderConfig(businessId, true);
    await hangupExotelCall({ config: cfg, exotelCallSid: detail.call.exotel_call_sid }).catch(() => {});
  }

  if (!isUsingFallback()) {
    await executeQuery("UPDATE ai_calls SET status = 'completed', ended_at = COALESCE(ended_at, NOW()) WHERE id = ?", [
      Number(callId)
    ]);
  }
  return getCallDetail(businessId, callId);
}

export async function getCallingAnalytics(businessId) {
  const numBizId = Number(businessId);
  if (isUsingFallback()) {
    return {
      totalCalls: 0,
      liveCalls: getActiveCallSessionsCount(numBizId),
      completedCalls: 0,
      avgDurationSec: 0,
      totalUsageCostUsd: 0,
      totalMinutes: 0
    };
  }

  const summaryRows = await executeQuery(
    `SELECT
       COUNT(*) as totalCalls,
       SUM(CASE WHEN status IN ('initiated','ringing','in_progress') THEN 1 ELSE 0 END) as liveCalls,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completedCalls,
       SUM(CASE WHEN status IN ('failed','no_answer','busy') THEN 1 ELSE 0 END) as failedCalls,
       COALESCE(AVG(NULLIF(duration_sec, 0)), 0) as avgDurationSec,
       COALESCE(SUM(duration_sec), 0) as totalDurationSec
     FROM ai_calls WHERE business_id = ?`,
    [numBizId]
  );

  const usageRows = await executeQuery(
    `SELECT COALESCE(SUM(estimated_cost_usd), 0) as totalCostUsd,
            COALESCE(SUM(tts_characters), 0) as totalTtsChars,
            COALESCE(SUM(llm_input_tokens + llm_output_tokens), 0) as totalLlmTokens
     FROM ai_call_usage_logs WHERE business_id = ?`,
    [numBizId]
  );

  const s = summaryRows?.[0] || {};
  const u = usageRows?.[0] || {};
  return {
    totalCalls: Number(s.totalCalls || 0),
    liveCalls: Math.max(Number(s.liveCalls || 0), getActiveCallSessionsCount(numBizId)),
    completedCalls: Number(s.completedCalls || 0),
    failedCalls: Number(s.failedCalls || 0),
    avgDurationSec: Math.round(Number(s.avgDurationSec || 0)),
    totalMinutes: Math.round(Number(s.totalDurationSec || 0) / 60),
    totalUsageCostUsd: Number(Number(u.totalCostUsd || 0).toFixed(4)),
    totalTtsChars: Number(u.totalTtsChars || 0),
    totalLlmTokens: Number(u.totalLlmTokens || 0)
  };
}

export async function listCallCampaigns(businessId) {
  const numBizId = Number(businessId);
  if (isUsingFallback()) return [];
  return executeQuery(
    `SELECT cp.*, a.name as agent_name
     FROM ai_call_campaigns cp
     LEFT JOIN ai_call_agents a ON a.id = cp.agent_id
     WHERE cp.business_id = ?
     ORDER BY cp.id DESC`,
    [numBizId]
  );
}

export async function createCallCampaign(businessId, userId, { name, description = '', agentId, contactIds = [], maxRetries = 2, concurrencyLimit = 2 }) {
  const numBizId = Number(businessId);
  await getCallAgentById(numBizId, agentId);
  if (!name || !String(name).trim()) {
    const err = new Error('Campaign name is required.');
    err.statusCode = 400;
    throw err;
  }

  let contacts = [];
  if (Array.isArray(contactIds) && contactIds.length > 0 && !isUsingFallback()) {
    const placeholders = contactIds.map(() => '?').join(',');
    contacts = await executeQuery(
      `SELECT id, phone, name FROM contacts WHERE business_id = ? AND id IN (${placeholders}) AND phone IS NOT NULL`,
      [numBizId, ...contactIds.map(Number)]
    );
  }

  const ins = await executeQuery(
    `INSERT INTO ai_call_campaigns (business_id, agent_id, name, description, status, total_contacts, max_retries, concurrency_limit, created_by)
     VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
    [numBizId, Number(agentId), String(name).trim(), description || null, contacts.length, Number(maxRetries), Number(concurrencyLimit), userId || null]
  );

  for (const c of contacts) {
    await executeQuery(
      `INSERT INTO ai_call_campaign_contacts (business_id, campaign_id, contact_id, phone_number, contact_name, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [numBizId, ins.insertId, c.id, c.phone, c.name || null]
    );
  }

  const rows = await executeQuery('SELECT * FROM ai_call_campaigns WHERE id = ? LIMIT 1', [ins.insertId]);
  return rows?.[0];
}

export async function launchCallCampaign(businessId, campaignId, publicBaseUrl = '') {
  const numBizId = Number(businessId);
  const rows = await executeQuery('SELECT * FROM ai_call_campaigns WHERE id = ? AND business_id = ? LIMIT 1', [
    Number(campaignId),
    numBizId
  ]);
  const camp = rows?.[0];
  if (!camp) {
    const err = new Error('Campaign not found.');
    err.statusCode = 404;
    throw err;
  }

  await executeQuery("UPDATE ai_call_campaigns SET status = 'running', started_at = COALESCE(started_at, NOW()) WHERE id = ?", [
    camp.id
  ]);

  // Dispatch pending contacts asynchronously respecting concurrency limit
  const pending = await executeQuery(
    "SELECT * FROM ai_call_campaign_contacts WHERE campaign_id = ? AND status = 'pending' LIMIT ?",
    [camp.id, Number(camp.concurrency_limit || 2)]
  );

  let dispatched = 0;
  for (const item of pending || []) {
    try {
      await executeQuery("UPDATE ai_call_campaign_contacts SET status = 'calling' WHERE id = ?", [item.id]);
      const callDetail = await startSingleOutboundCall({
        businessId: numBizId,
        agentId: camp.agent_id,
        toNumber: item.phone_number,
        contactId: item.contact_id,
        leadId: item.lead_id,
        contactName: item.contact_name,
        campaignId: camp.id,
        publicBaseUrl
      });
      await executeQuery("UPDATE ai_call_campaign_contacts SET status = 'completed', last_call_id = ? WHERE id = ?", [
        callDetail.call.id,
        item.id
      ]);
      dispatched++;
    } catch (err) {
      await executeQuery("UPDATE ai_call_campaign_contacts SET status = 'failed', last_error = ? WHERE id = ?", [
        String(err.message || 'Call failed').slice(0, 290),
        item.id
      ]);
    }
  }

  return { campaignId: camp.id, status: 'running', dispatched };
}
