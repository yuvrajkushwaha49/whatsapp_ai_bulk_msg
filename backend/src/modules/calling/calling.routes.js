import express, { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireTenant, requireRole } from '../../middleware/tenant.js';
import { getCallingProviderConfig, upsertCallingProviderConfig } from './callingConfig.service.js';
import { listElevenLabsVoices, synthesizeVoicePreview } from './elevenlabs.service.js';
import { verifyExotelWebhookAuth } from './exotel.service.js';
import {
  listCallAgents,
  getCallAgentById,
  createCallAgent,
  updateCallAgent,
  deleteCallAgent,
  listCallAgentKnowledge,
  addCallAgentKnowledge,
  deleteCallAgentKnowledge
} from './callingAgents.service.js';
import {
  startSingleOutboundCall,
  handleExotelInboundWebhook,
  handleExotelStatusWebhook,
  listCalls,
  getCallDetail,
  hangupCallById,
  getCallingAnalytics,
  listCallCampaigns,
  createCallCampaign,
  launchCallCampaign
} from './callingManager.service.js';
import { executeQuery } from '../../database/db.js';

const router = Router();
router.use(express.json({ limit: '5mb' }));
router.use(express.urlencoded({ extended: true }));

function resolvePublicBaseUrl(req) {
  if (process.env.PUBLIC_API_URL) return String(process.env.PUBLIC_API_URL).replace(/\/+$/, '');
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:5000').split(',')[0].trim();
  const isLocal = /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.)/i.test(host);
  const proto = isLocal ? (req.protocol || 'http') : 'https';
  return `${proto}://${host}`;
}

// ==========================================
// Public Exotel Webhooks (Verified via Webhook Secret if configured)
// ==========================================
router.post('/webhooks/exotel/inbound', async (req, res, next) => {
  try {
    const result = await handleExotelInboundWebhook(req.body || req.query || {});
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/webhooks/exotel/status', async (req, res, next) => {
  try {
    const result = await handleExotelStatusWebhook(req.body || {});
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// Authenticated Multi-Tenant Calling Routes
// ==========================================
router.use(authenticate, requireTenant);

// Provider Settings (Exotel + ElevenLabs)
router.get('/settings', async (req, res, next) => {
  try {
    const data = await getCallingProviderConfig(req.businessId, false);
    const baseUrl = resolvePublicBaseUrl(req);
    const wsProto = baseUrl.startsWith('https://') ? 'wss://' : 'ws://';
    const wsHost = baseUrl.replace(/^https?:\/\//, '');
    res.json({
      success: true,
      data: {
        ...data,
        webhookInboundUrl: `${baseUrl}/api/calling/webhooks/exotel/inbound`,
        webhookStatusUrl: `${baseUrl}/api/calling/webhooks/exotel/status`,
        websocketStreamUrl: `${wsProto}${wsHost}/ws/calling/exotel`
      }
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const data = await upsertCallingProviderConfig(req.businessId, req.body || {});
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ElevenLabs Voice Library & Preview
router.get('/voices', async (req, res, next) => {
  try {
    const cfg = await getCallingProviderConfig(req.businessId, true);
    const data = await listElevenLabsVoices(cfg.elevenlabsApiKey);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/voices/preview', async (req, res, next) => {
  try {
    const cfg = await getCallingProviderConfig(req.businessId, true);
    const audioBuf = await synthesizeVoicePreview({
      apiKey: cfg.elevenlabsApiKey,
      voiceId: req.body?.voiceId,
      text: req.body?.text,
      voiceSettings: req.body?.voiceSettings
    });
    res.setHeader('Content-Type', 'audio/mpeg');
    res.send(audioBuf);
  } catch (err) {
    next(err);
  }
});

// AI Calling Agents CRUD
router.get('/agents', async (req, res, next) => {
  try {
    const data = await listCallAgents(req.businessId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/agents', requireRole(['owner', 'admin', 'marketer']), async (req, res, next) => {
  try {
    const data = await createCallAgent(req.businessId, req.user?.id, req.body || {});
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/agents/:id', async (req, res, next) => {
  try {
    const data = await getCallAgentById(req.businessId, req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.put('/agents/:id', requireRole(['owner', 'admin', 'marketer']), async (req, res, next) => {
  try {
    const data = await updateCallAgent(req.businessId, req.params.id, req.body || {});
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/agents/:id', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const data = await deleteCallAgent(req.businessId, req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Agent Knowledge Base
router.get('/agents/:id/knowledge', async (req, res, next) => {
  try {
    const data = await listCallAgentKnowledge(req.businessId, req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/agents/:id/knowledge', requireRole(['owner', 'admin', 'marketer']), async (req, res, next) => {
  try {
    const data = await addCallAgentKnowledge(req.businessId, req.params.id, req.body || {});
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/agents/:id/knowledge/:kbId', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const data = await deleteCallAgentKnowledge(req.businessId, req.params.id, req.params.kbId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Calls, Live Calls, Single Outbound & Hangup
router.get('/calls', async (req, res, next) => {
  try {
    const data = await listCalls(req.businessId, req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/calls/:id', async (req, res, next) => {
  try {
    const data = await getCallDetail(req.businessId, req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/outbound/single', requireRole(['owner', 'admin', 'marketer', 'agent']), async (req, res, next) => {
  try {
    const data = await startSingleOutboundCall({
      businessId: req.businessId,
      agentId: req.body?.agentId,
      toNumber: req.body?.toNumber,
      contactId: req.body?.contactId,
      leadId: req.body?.leadId,
      contactName: req.body?.contactName,
      publicBaseUrl: resolvePublicBaseUrl(req)
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/calls/:id/hangup', requireRole(['owner', 'admin', 'agent']), async (req, res, next) => {
  try {
    const data = await hangupCallById(req.businessId, req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Campaigns
router.get('/campaigns', async (req, res, next) => {
  try {
    const data = await listCallCampaigns(req.businessId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/campaigns', requireRole(['owner', 'admin', 'marketer']), async (req, res, next) => {
  try {
    const data = await createCallCampaign(req.businessId, req.user?.id, req.body || {});
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/campaigns/:id/start', requireRole(['owner', 'admin', 'marketer']), async (req, res, next) => {
  try {
    const data = await launchCallCampaign(req.businessId, req.params.id, resolvePublicBaseUrl(req));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Analytics & Usage
router.get('/analytics', async (req, res, next) => {
  try {
    const data = await getCallingAnalytics(req.businessId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/usage', async (req, res, next) => {
  try {
    const rows = await executeQuery(
      `SELECT u.*, a.name as agent_name
       FROM ai_call_usage_logs u
       LEFT JOIN ai_call_agents a ON a.id = u.agent_id
       WHERE u.business_id = ?
       ORDER BY u.id DESC LIMIT 100`,
      [Number(req.businessId)]
    ).catch(() => []);
    res.json({ success: true, data: rows || [] });
  } catch (err) {
    next(err);
  }
});

export default router;
