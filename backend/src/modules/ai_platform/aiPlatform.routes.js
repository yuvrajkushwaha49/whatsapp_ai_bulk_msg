import express, { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTenant, requireRole, requireSuperAdmin } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validate.js';
import { attachRequestContext, aiGatewayErrorHandler } from './requestContext.js';
import { aiTenantRateLimitMiddleware } from './rateLimiter.js';
import { processEnterpriseAgentRequest } from './aiGateway.service.js';
import {
  createAgent,
  listAgents,
  getAgentById,
  publishPromptVersion,
  getPromptHistory
} from './promptManager.service.js';
import { ingestKnowledgeSource, deleteKnowledgeSource, retrieveKnowledge } from './rag.service.js';
import { executeTool, TOOL_REGISTRY } from './tools.service.js';
import { resolveExecutionPrincipal } from './rbac.service.js';
import { invalidateAgentCache } from './cacheRouter.service.js';
import {
  storeUserOAuthToken,
  revokeUserOAuthToken,
  listUserOAuthConnections
} from './oauthVault.service.js';
import { getObservabilityDashboard } from './observability.service.js';
import { listAiChatMessages } from './chatHistory.service.js';
import { runEvaluationSuite, publishAgentWithEvalGate, listEvaluationReports } from './evaluations.service.js';
import { createAgentFromWebsite } from './websiteBuilder.service.js';
import {
  getPublicAiConfigSummary,
  updateSuperAdminAiConfig,
  getRuntimeAiConfig,
  verifyAiProviderConnection,
  togglePlatformAi,
  addAiModelProfile,
  updateAiModelProfile,
  deleteAiModelProfile
} from './aiConfig.service.js';
import {
  ensureAgentEmbedConfig,
  updateAgentWidgetConfig,
  parseWidgetConfig,
  removeEmbedDomain,
  resolveAgentByEmbedToken,
  validateAndTrackEmbedDomain,
  buildWidgetScript,
  getSuperAdminEmbedLimitsSummary,
  setSuperAdminEmbedLimits
} from './widgetEmbed.service.js';

const router = Router();

function resolvePublicBaseUrl(req) {
  if (process.env.PUBLIC_API_URL) {
    return String(process.env.PUBLIC_API_URL).replace(/\/+$/, '');
  }
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:5000').split(',')[0].trim();
  const isLocal = /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.)/i.test(host);
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = isLocal ? (forwardedProto || req.protocol || 'http') : 'https';
  return `${proto}://${host}`;
}

// Layer 1: Tight payload limit (512kb) & Request ID correlation
router.use(express.json({ limit: '512kb' }));
router.use(attachRequestContext);

// Public Website Embed Widget Routes (authenticated by agent embed_token + Super Admin site count limit)
router.get('/widget/:embedToken.js', async (req, res, next) => {
  try {
    const agent = await resolveAgentByEmbedToken(req.params.embedToken);
    if (!agent) {
      return res.status(404).type('application/javascript').send('/* Invalid AI Widget Token */');
    }
    await validateAndTrackEmbedDomain({
      agent,
      originHeader: req.headers.origin,
      refererHeader: req.headers.referer
    });
    const apiBaseUrl = resolvePublicBaseUrl(req);
    const js = buildWidgetScript({
      embedToken: agent.embed_token,
      apiBaseUrl,
      agentName: agent.name,
      widgetConfig: parseWidgetConfig(agent.widget_config_json || agent.widget_config)
    });
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.type('application/javascript').send(js);
  } catch (err) {
    if (err.code === 'EMBED_SITE_LIMIT_REACHED') {
      return res.status(403).type('application/javascript').send(`console.warn(${JSON.stringify(err.message)});`);
    }
    next(err);
  }
});

router.options('/widget/:embedToken/chat', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.status(204).end();
});

router.post('/widget/:embedToken/chat', async (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const agent = await resolveAgentByEmbedToken(req.params.embedToken);
    if (!agent) {
      return res.status(404).json({ success: false, error: { code: 'INVALID_EMBED_TOKEN', message: 'Invalid widget token.' } });
    }
    await validateAndTrackEmbedDomain({
      agent,
      originHeader: req.headers.origin,
      refererHeader: req.headers.referer
    });
    const message = String(req.body?.message || '').trim();
    if (!message || message.length > 4000) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_MESSAGE', message: 'Message is required (max 4000 chars).' } });
    }
    const result = await processEnterpriseAgentRequest({
      requestId: req.requestId,
      tenantId: Number(agent.business_id),
      user: null,
      agentId: Number(agent.id),
      channel: 'web_widget',
      sessionId: req.body?.sessionId || null,
      message
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.use(authenticate, requireTenant);
router.use(aiTenantRateLimitMiddleware(60));

const createAgentSchema = {
  body: z.object({
    name: z.string().min(2).max(120),
    channel: z.enum(['whatsapp', 'web_widget', 'dashboard']).optional(),
    allowedTools: z.array(z.string()).optional(),
    guardrailPolicy: z.record(z.any()).optional(),
    instructions: z.object({
      agentIdentity: z.string().max(1000).optional(),
      businessIdentity: z.string().max(500).optional(),
      personality: z.string().max(300).optional(),
      tone: z.string().max(150).optional(),
      language: z.string().max(150).optional(),
      businessRules: z.array(z.string()).optional(),
      allowedActions: z.array(z.string()).optional(),
      restrictedActions: z.array(z.string()).optional(),
      fallbackBehavior: z.string().max(500).optional(),
      handoffInstructions: z.string().max(500).optional()
    }).optional()
  })
};

const websiteAgentSchema = {
  body: z.object({
    websiteUrl: z.string().url().max(1000),
    name: z.string().min(2).max(120).optional(),
    channel: z.enum(['whatsapp', 'web_widget', 'dashboard']).optional()
  })
};

const chatSchema = {
  body: z.object({
    agentId: z.number().int().positive(),
    channel: z.enum(['whatsapp', 'whatsapp_customer', 'web_widget', 'dashboard']).optional(),
    conversationId: z.number().int().positive().nullable().optional(),
    sessionId: z.string().max(100).nullable().optional(),
    message: z.string().min(1).max(4000),
    isPrivateContext: z.boolean().optional(),
    confirmed: z.boolean().optional(),
    idempotencyKey: z.string().max(120).optional(),
    toolCall: z.object({
      name: z.string().min(1),
      arguments: z.record(z.any()).optional()
    }).nullable().optional()
  })
};

const knowledgeIngestSchema = {
  body: z.object({
    title: z.string().min(1).max(200),
    sourceType: z.enum(['document', 'website', 'faq', 'product']).optional(),
    content: z.string().max(100000).optional(),
    sourceUrl: z.string().url().nullable().optional(),
    isPrivate: z.boolean().optional()
  })
};

const toolExecSchema = {
  body: z.object({
    toolName: z.string().min(1),
    input: z.record(z.any()).optional(),
    confirmed: z.boolean().optional(),
    idempotencyKey: z.string().max(120).optional()
  })
};

const oauthStoreSchema = {
  body: z.object({
    provider: z.string().min(2).max(60),
    accessToken: z.string().min(4),
    refreshToken: z.string().optional(),
    scopes: z.array(z.string()).optional(),
    expiresAt: z.string().optional()
  })
};

const aiConfigSchema = {
  body: z.object({
    aiEnabled: z.boolean().optional(),
    activeProvider: z.enum(['gemini', 'openai', 'anthropic']),
    apiKey: z.string().max(500).optional(),
    clearApiKey: z.boolean().optional(),
    lightModel: z.string().min(2).max(100),
    toolModel: z.string().min(2).max(100),
    reasoningModel: z.string().min(2).max(100),
    embeddingModel: z.string().min(2).max(100),
    fallbackModel: z.string().min(2).max(100),
    temperature: z.number().min(0).max(2).optional(),
    maxOutputTokens: z.number().int().min(64).max(8192).optional()
  })
};

const addModelProfileSchema = {
  body: z.object({
    name: z.string().min(2).max(100),
    provider: z.enum(['gemini', 'openai', 'anthropic']),
    model: z.string().min(2).max(100),
    apiKey: z.string().min(4).max(500),
    enabled: z.boolean().optional(),
    isDefault: z.boolean().optional()
  })
};

// Public (authenticated) safe AI runtime status — never exposes API keys
router.get('/ai-config', async (req, res, next) => {
  try {
    const data = await getPublicAiConfigSummary();
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

// Super Admin only: configure platform AI provider, models & encrypted API key
router.put('/admin/ai-config', requireSuperAdmin, validate(aiConfigSchema), async (req, res, next) => {
  try {
    const data = await updateSuperAdminAiConfig({
      ...req.body,
      updatedBy: req.user.id
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/ai-config/test', requireSuperAdmin, async (req, res, next) => {
  try {
    const rt = await getRuntimeAiConfig();
    const provider = req.body?.activeProvider || rt.activeProvider;
    const model = req.body?.toolModel || rt.toolModel;
    const apiKey = (req.body?.apiKey && String(req.body.apiKey).trim()) || rt.apiKey;
    const result = await verifyAiProviderConnection({ provider, apiKey, model });
    res.status(result.ok ? 200 : 422).json({
      success: result.ok,
      requestId: req.requestId,
      data: result,
      ...(result.ok ? {} : { error: { code: 'AI_API_VERIFICATION_FAILED', message: result.error } })
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/ai-config/toggle', requireSuperAdmin, async (req, res, next) => {
  try {
    const data = await togglePlatformAi({ enabled: Boolean(req.body?.enabled), updatedBy: req.user.id });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/ai-config/models', requireSuperAdmin, validate(addModelProfileSchema), async (req, res, next) => {
  try {
    const data = await addAiModelProfile({ ...req.body, updatedBy: req.user.id });
    res.status(201).json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/ai-config/models/:profileId', requireSuperAdmin, async (req, res, next) => {
  try {
    const data = await updateAiModelProfile({
      profileId: req.params.profileId,
      enabled: req.body?.enabled,
      isDefault: req.body?.isDefault,
      updatedBy: req.user.id
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/admin/ai-config/models/:profileId', requireSuperAdmin, async (req, res, next) => {
  try {
    const data = await deleteAiModelProfile({
      profileId: req.params.profileId,
      updatedBy: req.user.id
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Website Embed Site Limits (how many websites an agent embed code can run on)
router.get('/admin/embed-limits', requireSuperAdmin, async (req, res, next) => {
  try {
    const data = await getSuperAdminEmbedLimitsSummary();
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.put('/admin/embed-limits', requireSuperAdmin, async (req, res, next) => {
  try {
    const data = await setSuperAdminEmbedLimits({
      globalMaxEmbedSites: req.body?.globalMaxEmbedSites,
      tenantId: req.body?.tenantId || null,
      tenantMaxEmbedSites: req.body?.tenantMaxEmbedSites,
      updatedBy: req.user.id
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

// Agent Website Embed Code & Registered Domains
router.get('/agents/:agentId/embed', async (req, res, next) => {
  try {
    const data = await ensureAgentEmbedConfig({
      tenantId: req.businessId,
      agentId: req.params.agentId,
      publicApiBase: resolvePublicBaseUrl(req)
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.put('/agents/:agentId/embed/config', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const data = await updateAgentWidgetConfig({
      tenantId: req.businessId,
      agentId: req.params.agentId,
      widgetConfig: req.body || {},
      publicApiBase: resolvePublicBaseUrl(req)
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/agents/:agentId/embed/domains', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    await removeEmbedDomain({
      tenantId: req.businessId,
      agentId: req.params.agentId,
      domain: req.body?.domain || req.query?.domain
    });
    const data = await ensureAgentEmbedConfig({
      tenantId: req.businessId,
      agentId: req.params.agentId,
      publicApiBase: resolvePublicBaseUrl(req)
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

// Agent Management & Prompt Versioning (Layer 2)
router.get('/agents', async (req, res, next) => {
  try {
    const data = await listAgents({ tenantId: req.businessId });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.post('/agents', requireRole(['owner', 'admin']), validate(createAgentSchema), async (req, res, next) => {
  try {
    const result = await createAgent({ tenantId: req.businessId, userId: req.user.id, ...req.body });
    res.status(201).json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/agents/from-website', requireRole(['owner', 'admin', 'marketer']), validate(websiteAgentSchema), async (req, res, next) => {
  try {
    const result = await createAgentFromWebsite({
      tenantId: req.businessId,
      userId: req.user.id,
      websiteUrl: req.body.websiteUrl,
      name: req.body.name,
      channel: req.body.channel || 'web_widget'
    });
    res.status(201).json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/agents/:agentId', async (req, res, next) => {
  try {
    const bundle = await getAgentById({ tenantId: req.businessId, agentId: req.params.agentId });
    if (!bundle) {
      return res.status(404).json({ success: false, requestId: req.requestId, error: { code: 'AGENT_NOT_FOUND', message: 'Agent not found' } });
    }
    res.json({ success: true, requestId: req.requestId, data: bundle });
  } catch (err) {
    next(err);
  }
});

router.post('/agents/:agentId/prompts', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const prompt = await publishPromptVersion({
      tenantId: req.businessId,
      agentId: req.params.agentId,
      userId: req.user.id,
      instructions: req.body?.instructions || req.body || {}
    });
    res.status(201).json({ success: true, requestId: req.requestId, data: prompt });
  } catch (err) {
    next(err);
  }
});

router.get('/agents/:agentId/prompts', async (req, res, next) => {
  try {
    const data = await getPromptHistory({ tenantId: req.businessId, agentId: req.params.agentId });
    res.json({
      success: true,
      requestId: req.requestId,
      data
    });
  } catch (err) {
    next(err);
  }
});

// Stored AI Chat History per Agent
router.get('/agents/:agentId/chats', async (req, res, next) => {
  try {
    const data = await listAiChatMessages({
      tenantId: req.businessId,
      agentId: req.params.agentId,
      sessionId: req.query.sessionId || null,
      limit: req.query.limit || 100
    });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

// Production Publish with Automated Security Evaluation Gate (Layer 8)
router.post('/agents/:agentId/publish', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const result = await publishAgentWithEvalGate({ tenantId: req.businessId, agentId: req.params.agentId });
    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

// RAG Knowledge Management (Layer 3)
router.post('/agents/:agentId/knowledge', requireRole(['owner', 'admin', 'marketer']), validate(knowledgeIngestSchema), async (req, res, next) => {
  try {
    const result = await ingestKnowledgeSource({
      tenantId: req.businessId,
      agentId: Number(req.params.agentId),
      ...req.body,
      onKnowledgeChanged: invalidateAgentCache
    });
    res.status(201).json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/agents/:agentId/knowledge/:sourceId', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const result = await deleteKnowledgeSource({
      tenantId: req.businessId,
      agentId: Number(req.params.agentId),
      sourceId: Number(req.params.sourceId),
      onKnowledgeChanged: invalidateAgentCache
    });
    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/agents/:agentId/knowledge/search', async (req, res, next) => {
  try {
    const result = await retrieveKnowledge({
      tenantId: req.businessId,
      agentId: Number(req.params.agentId),
      query: String(req.query.q || '')
    });
    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

// Controlled Tool Execution (Layer 4 & 5)
router.get('/tools', (req, res) => {
  const safeTools = Object.values(TOOL_REGISTRY).map((t) => ({
    name: t.name,
    description: t.description,
    permission: t.permission,
    stateChanging: t.stateChanging,
    requiresConfirmation: t.requiresConfirmation
  }));
  res.json({ success: true, requestId: req.requestId, data: safeTools });
});

router.post('/agents/:agentId/tools/execute', validate(toolExecSchema), async (req, res, next) => {
  try {
    const bundle = await getAgentById({ tenantId: req.businessId, agentId: req.params.agentId });
    if (!bundle) {
      return res.status(404).json({ success: false, requestId: req.requestId, error: { code: 'AGENT_NOT_FOUND', message: 'Agent not found' } });
    }
    const principal = resolveExecutionPrincipal({ user: req.user, channel: 'dashboard', tenantId: req.businessId });
    const result = await executeTool({
      toolName: req.body.toolName,
      rawInput: req.body.input || {},
      principal,
      agentAllowedTools: bundle.agent.allowed_tools || [],
      idempotencyKey: req.body.idempotencyKey || null,
      confirmed: Boolean(req.body.confirmed),
      requestId: req.requestId
    });
    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

// Unified 8-Layer AI Chat Gateway
router.post('/chat', validate(chatSchema), async (req, res, next) => {
  try {
    const result = await processEnterpriseAgentRequest({
      requestId: req.requestId,
      tenantId: req.businessId,
      user: req.user,
      ...req.body
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// User-Delegated OAuth Token Vault (Layer 5 — never exposes raw tokens)
router.get('/oauth/tokens', async (req, res, next) => {
  try {
    const data = await listUserOAuthConnections({ tenantId: req.businessId, userId: req.user.id });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.post('/oauth/tokens', validate(oauthStoreSchema), async (req, res, next) => {
  try {
    const data = await storeUserOAuthToken({ tenantId: req.businessId, userId: req.user.id, ...req.body });
    res.status(201).json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/oauth/tokens/:provider', async (req, res, next) => {
  try {
    const data = await revokeUserOAuthToken({ tenantId: req.businessId, userId: req.user.id, provider: req.params.provider });
    res.json({ success: true, requestId: req.requestId, data });
  } catch (err) {
    next(err);
  }
});

// Observability & Automated Evaluations (Layer 8)
router.get('/observability', requireRole(['owner', 'admin']), (req, res) => {
  res.json({
    success: true,
    requestId: req.requestId,
    data: getObservabilityDashboard({ tenantId: req.businessId })
  });
});

router.post('/agents/:agentId/evaluations/run', requireRole(['owner', 'admin']), async (req, res, next) => {
  try {
    const report = await runEvaluationSuite({
      tenantId: req.businessId,
      agentId: Number(req.params.agentId),
      triggerReason: req.body?.triggerReason || 'manual'
    });
    res.json({ success: true, requestId: req.requestId, data: report });
  } catch (err) {
    next(err);
  }
});

router.get('/agents/:agentId/evaluations', requireRole(['owner', 'admin']), (req, res) => {
  res.json({
    success: true,
    requestId: req.requestId,
    data: listEvaluationReports({ tenantId: req.businessId, agentId: req.params.agentId })
  });
});

router.use(aiGatewayErrorHandler);

export default router;
