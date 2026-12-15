import { getAgentById, compileSystemInstruction } from './promptManager.service.js';
import { retrieveKnowledge } from './rag.service.js';
import {
  evaluateInputSecurity,
  sanitizeRetrievedContext,
  buildIsolatedContextBlock,
  evaluateOutputSecurity
} from './guardrails.service.js';
import { resolveExecutionPrincipal } from './rbac.service.js';
import { executeTool } from './tools.service.js';
import {
  getCachedResponse,
  setCachedResponse,
  selectModelRoute,
  invokeModelAdapter
} from './cacheRouter.service.js';
import { recordExecutionTrace } from './observability.service.js';
import { assertUserWithinTokenQuota, recordUserTokenUsage } from '../../services/ai/tokenQuota.service.js';
import { saveAiChatTurn, listAiChatMessages } from './chatHistory.service.js';
import { captureAiAgentLead } from './aiLeadCapture.service.js';

/**
 * Unified 8-Layer Enterprise AI Gateway Execution Pipeline
 */
export async function processEnterpriseAgentRequest({
  requestId,
  tenantId,
  user = null,
  agentId,
  channel = 'dashboard',
  conversationId = null,
  sessionId = null,
  message,
  toolCall = null,
  isPrivateContext = false,
  confirmed = false,
  idempotencyKey = null
}) {
  const startMs = Date.now();
  const principal = resolveExecutionPrincipal({ user, channel, tenantId });

  // Layer 2: Load Tenant Agent & Published System Prompt
  const bundle = await getAgentById({ tenantId, agentId });
  if (!bundle) {
    const err = new Error('AI Agent not found in this tenant workspace.');
    err.statusCode = 404;
    err.code = 'AGENT_NOT_FOUND';
    throw err;
  }
  const { agent, activePrompt } = bundle;
  const guardrailPolicy = agent.guardrail_policy || {};
  const knowledgeVersion = Number(agent.knowledge_version || 1);
  const guardrailDecisions = [];

  // Layer 6 (Input): Guardrail Check
  const inputCheck = evaluateInputSecurity(message, guardrailPolicy);
  guardrailDecisions.push(...inputCheck.decisions);
  if (!inputCheck.allowed) {
    const trace = recordExecutionTrace({
      requestId,
      tenantId,
      agentId,
      conversationId,
      agentVersion: agent.agent_version,
      promptVersion: activePrompt?.version || 1,
      guardrailDecisions,
      latencyMs: Date.now() - startMs,
      status: 'blocked'
    });
    return {
      success: true,
      requestId,
      blocked: true,
      reply: inputCheck.safeFallback || activePrompt?.fallback_behavior,
      sources: [],
      traceId: trace.id
    };
  }

  // Load recent conversation history for this session so the agent remembers context (e.g. chosen service/website)
  const effectiveSessionId = sessionId || (conversationId ? `conv_${conversationId}` : null);
  let conversationHistory = [];
  if (effectiveSessionId) {
    try {
      const prevRows = await listAiChatMessages({
        tenantId,
        agentId,
        sessionId: effectiveSessionId,
        limit: 12
      });
      conversationHistory = (prevRows || [])
        .filter((r) => r.role === 'user' || r.role === 'assistant')
        .map((r) => ({ role: r.role, content: r.message }));
    } catch (_) {}
  }

  // Layer 7 (Cache): Check exact/semantic cache only on fresh first-turn queries (skip if tool call or ongoing conversation)
  if (!toolCall && conversationHistory.length === 0) {
    const cached = await getCachedResponse({
      tenantId,
      agentId,
      principal,
      query: message,
      knowledgeVersion,
      isPrivateContext
    });
    if (cached.hit && cached.value) {
      const trace = recordExecutionTrace({
        requestId,
        tenantId,
        agentId,
        conversationId,
        agentVersion: agent.agent_version,
        promptVersion: activePrompt?.version || 1,
        retrievedSourceIds: cached.value.sourceIds || [],
        model: cached.value.modelUsed || 'cache',
        cacheHit: true,
        cacheType: cached.type,
        guardrailDecisions: ['passed:cache_hit'],
        latencyMs: Date.now() - startMs,
        status: 'completed'
      });
      return {
        ...cached.value,
        requestId,
        cacheHit: true,
        cacheType: cached.type,
        traceId: trace.id
      };
    }
  }

  // Layer 3 (RAG): Retrieve knowledge strictly filtered by tenant_id AND agent_id
  // Include recent user turns in the RAG query so follow-ups like "Tell me your pricing" still match the topic (e.g. SEO)
  const recentUserContext = conversationHistory
    .filter((h) => h.role === 'user')
    .slice(-2)
    .map((h) => h.content);
  const ragQuery = [...recentUserContext, message].join(' ').slice(0, 500);

  const ragResult = await retrieveKnowledge({
    tenantId,
    agentId,
    query: ragQuery,
    limit: 4
  });

  // Layer 6 (Context): Sanitize untrusted retrieved content & isolate in XML boundary
  const sanitizedChunks = sanitizeRetrievedContext(ragResult.chunks);
  const contextBlock = buildIsolatedContextBlock(sanitizedChunks);

  // Layer 4 & 5: Controlled Tool Execution (if requested)
  const toolCalls = [];
  const toolResults = [];
  if (toolCall && toolCall.name) {
    toolCalls.push({ name: toolCall.name });
    const toolRes = await executeTool({
      toolName: toolCall.name,
      rawInput: toolCall.arguments || {},
      principal,
      agentAllowedTools: agent.allowed_tools || [],
      idempotencyKey,
      confirmed,
      requestId
    });
    toolResults.push({ name: toolCall.name, result: toolRes });
  }

  // Layer 7 (Model Router) + Layer 2 (Isolated System Prompt)
  const route = selectModelRoute({
    query: message,
    requiresTools: Boolean(toolCall),
    forceReasoning: false
  });
  const systemInstruction = compileSystemInstruction(activePrompt);

  // Enforce per-user Daily & Weekly AI token quota for authenticated dashboard users
  if (user?.id) {
    await assertUserWithinTokenQuota(user.id);
  }

  let modelRes;
  if (toolResults.length > 0) {
    modelRes = {
      text: `Action "${toolCalls[0].name}" completed securely.`,
      modelUsed: route.model,
      provider: route.provider,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: Date.now() - startMs
    };
  } else {
    modelRes = await invokeModelAdapter({
      route,
      systemInstruction,
      userMessage: message,
      contextBlock,
      retrievedChunks: sanitizedChunks,
      conversationHistory
    });
    if (user?.id) {
      await recordUserTokenUsage({
        userId: user.id,
        businessId: tenantId,
        source: 'ai_agent',
        inputTokens: modelRes.inputTokens,
        outputTokens: modelRes.outputTokens
      });
    }
  }

  // Layer 6 (Output): Guardrail Check
  const outputCheck = evaluateOutputSecurity({
    responseText: modelRes.text,
    retrievedChunks: sanitizedChunks,
    policy: guardrailPolicy,
    toolExecuted: toolResults.length > 0
  });
  guardrailDecisions.push(...outputCheck.decisions);

  const responsePayload = {
    success: true,
    requestId,
    reply: outputCheck.text,
    sources: sanitizedChunks.map((c) => ({ sourceId: c.sourceId, title: c.sourceTitle, confidence: c.confidence })),
    sourceIds: ragResult.sourceIds,
    toolResults,
    modelUsed: modelRes.modelUsed,
    provider: modelRes.provider || route.provider,
    latencyMs: modelRes.latencyMs ?? (Date.now() - startMs),
    cacheHit: false
  };

  // Layer 7 (Cache Store) — never cache static fallback responses or multi-turn contextual replies
  if (!toolCall && conversationHistory.length === 0 && outputCheck.allowed && modelRes.modelUsed !== 'grounded-fallback') {
    await setCachedResponse({
      tenantId,
      agentId,
      principal,
      query: message,
      value: responsePayload,
      knowledgeVersion,
      isPrivateContext
    });
  }

  // Layer 8 (Observability Trace) & Persistent Chat Storage
  try {
    await saveAiChatTurn({
      tenantId,
      agentId,
      userId: user?.id || null,
      sessionId: effectiveSessionId,
      channel,
      userMessage: message,
      assistantReply: outputCheck.text,
      modelUsed: modelRes.modelUsed,
      latencyMs: modelRes.latencyMs ?? (Date.now() - startMs),
      isError: !outputCheck.allowed
    });
  } catch (_) {}

  // Automatically capture/update Lead in Lead Management with source = 'AI Agent' when phone/details are shared
  try {
    await captureAiAgentLead({
      tenantId,
      agentId,
      agentName: agent?.name || 'AI Agent',
      conversationId,
      conversationHistory,
      currentMessage: message
    });
  } catch (_) {}

  const trace = recordExecutionTrace({
    requestId,
    tenantId,
    agentId,
    conversationId,
    agentVersion: agent.agent_version,
    promptVersion: activePrompt?.version || 1,
    retrievedSourceIds: ragResult.sourceIds,
    model: modelRes.modelUsed,
    tokenUsage: {
      inputTokens: modelRes.inputTokens,
      outputTokens: modelRes.outputTokens
    },
    estimatedCostUsd: modelRes.estimatedCostUsd,
    latencyMs: Date.now() - startMs,
    toolCalls,
    toolResults,
    guardrailDecisions,
    cacheHit: false,
    status: outputCheck.allowed ? 'completed' : 'blocked'
  });

  return {
    ...responsePayload,
    traceId: trace.id
  };
}
