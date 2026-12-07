import { getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { redactSecrets } from '../../utils/crypto.js';
import { getCacheStats } from './cacheRouter.service.js';

function ensureTraceStore() {
  const store = getMemoryStore();
  if (!store.ai_execution_traces) store.ai_execution_traces = [];
  return store.ai_execution_traces;
}

/**
 * Layer 8: Record complete AI execution trace with automatic secret redaction
 */
export function recordExecutionTrace(trace) {
  const traces = ensureTraceStore();
  const cleanTrace = redactSecrets({
    id: traces.length + 1,
    requestId: trace.requestId,
    tenantId: Number(trace.tenantId),
    agentId: trace.agentId ? Number(trace.agentId) : null,
    conversationId: trace.conversationId || null,
    agentVersion: trace.agentVersion || 1,
    promptVersion: trace.promptVersion || 1,
    retrievedSourceIds: Array.isArray(trace.retrievedSourceIds) ? trace.retrievedSourceIds : [],
    model: trace.model || 'none',
    tokenUsage: {
      inputTokens: Number(trace.tokenUsage?.inputTokens || 0),
      outputTokens: Number(trace.tokenUsage?.outputTokens || 0),
      totalTokens: Number(trace.tokenUsage?.inputTokens || 0) + Number(trace.tokenUsage?.outputTokens || 0)
    },
    estimatedCostUsd: Number(trace.estimatedCostUsd || 0),
    latencyMs: Number(trace.latencyMs || 0),
    toolCalls: Array.isArray(trace.toolCalls) ? trace.toolCalls : [],
    toolResults: Array.isArray(trace.toolResults) ? trace.toolResults : [],
    guardrailDecisions: Array.isArray(trace.guardrailDecisions) ? trace.guardrailDecisions : [],
    cacheHit: Boolean(trace.cacheHit),
    cacheType: trace.cacheType || null,
    errors: trace.errors || null,
    status: trace.status || 'completed',
    createdAt: new Date().toISOString()
  });

  traces.unshift(cleanTrace);
  if (traces.length > 1000) traces.length = 1000;
  saveMemoryStore();
  return cleanTrace;
}

/**
 * Tenant-scoped Observability, Cost & Performance Dashboard
 */
export function getObservabilityDashboard({ tenantId, limit = 50 }) {
  const traces = ensureTraceStore().filter((t) => Number(t.tenantId) === Number(tenantId));
  const totalRequests = traces.length;
  const totalTokens = traces.reduce((s, t) => s + Number(t.tokenUsage?.totalTokens || 0), 0);
  const totalCostUsd = Number(traces.reduce((s, t) => s + Number(t.estimatedCostUsd || 0), 0).toFixed(6));
  const avgLatencyMs = totalRequests > 0
    ? Math.round(traces.reduce((s, t) => s + Number(t.latencyMs || 0), 0) / totalRequests)
    : 0;
  const errorCount = traces.filter((t) => t.status === 'error' || t.errors).length;
  const blockedCount = traces.filter((t) => t.status === 'blocked').length;
  const cacheHits = traces.filter((t) => t.cacheHit).length;

  return {
    summary: {
      totalRequests,
      totalTokens,
      totalCostUsd,
      avgLatencyMs,
      errorCount,
      blockedCount,
      cacheHitRate: totalRequests > 0 ? Number(((cacheHits / totalRequests) * 100).toFixed(1)) : 0,
      globalCacheStats: getCacheStats()
    },
    recentTraces: traces.slice(0, limit)
  };
}
