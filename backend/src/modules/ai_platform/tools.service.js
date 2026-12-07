import { z } from 'zod';
import { getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { authorizeAction } from './rbac.service.js';
import { assertSafeExternalUrl } from './ssrfGuard.js';
import { logStructured } from './requestContext.js';
import { redactSecrets } from '../../utils/crypto.js';

function ensureToolStores() {
  const store = getMemoryStore();
  if (!store.contacts) store.contacts = [];
  if (!store.automation_callbacks) store.automation_callbacks = [];
  if (!store.whatsapp_conversations) store.whatsapp_conversations = [];
  if (!store.ai_tool_idempotency) store.ai_tool_idempotency = {};
  if (!store.audit_logs) store.audit_logs = [];
  return store;
}

/**
 * Controlled Tool Registry with strict Zod input & output schemas, permissions, and confirmation flags
 */
export const TOOL_REGISTRY = {
  capture_lead: {
    name: 'capture_lead',
    description: 'Capture a new customer lead into the tenant workspace.',
    permission: 'tool:capture_lead',
    stateChanging: true,
    requiresConfirmation: false,
    timeoutMs: 5000,
    inputSchema: z.object({
      name: z.string().min(1).max(120),
      phone: z.string().min(7).max(20),
      email: z.string().email().optional().or(z.literal('')),
      source: z.string().max(60).optional(),
      notes: z.string().max(500).optional()
    }),
    outputSchema: z.object({
      leadId: z.number(),
      status: z.string(),
      created: z.boolean()
    })
  },
  qualify_lead: {
    name: 'qualify_lead',
    description: 'Update lead qualification score and status for an existing lead.',
    permission: 'tool:qualify_lead',
    stateChanging: true,
    requiresConfirmation: false,
    timeoutMs: 5000,
    inputSchema: z.object({
      leadId: z.number().int().positive(),
      qualificationStatus: z.enum(['New Lead', 'Qualified', 'Callback Requested', 'Converted', 'Lost']),
      score: z.number().min(0).max(100).optional()
    }),
    outputSchema: z.object({
      leadId: z.number(),
      qualificationStatus: z.string(),
      score: z.number().optional()
    })
  },
  create_crm_lead: {
    name: 'create_crm_lead',
    description: 'Create a high-priority CRM lead with explicit confirmation.',
    permission: 'tool:create_crm_lead',
    stateChanging: true,
    requiresConfirmation: true,
    timeoutMs: 5000,
    inputSchema: z.object({
      name: z.string().min(1).max(120),
      phone: z.string().min(7).max(20),
      company: z.string().max(120).optional(),
      dealValue: z.number().nonnegative().optional()
    }),
    outputSchema: z.object({
      leadId: z.number(),
      crmStatus: z.string()
    })
  },
  check_availability: {
    name: 'check_availability',
    description: 'Check callback / consultation slots for a given date.',
    permission: 'tool:check_availability',
    stateChanging: false,
    requiresConfirmation: false,
    timeoutMs: 4000,
    inputSchema: z.object({
      date: z.string().min(4).max(30)
    }),
    outputSchema: z.object({
      date: z.string(),
      availableSlots: z.array(z.string())
    })
  },
  book_callback: {
    name: 'book_callback',
    description: 'Schedule a callback request for a customer.',
    permission: 'tool:book_callback',
    stateChanging: true,
    requiresConfirmation: false,
    timeoutMs: 5000,
    inputSchema: z.object({
      name: z.string().min(1).max(120),
      phone: z.string().min(7).max(20),
      preferredTime: z.string().min(2).max(80)
    }),
    outputSchema: z.object({
      callbackId: z.number(),
      status: z.string(),
      preferredTime: z.string()
    })
  },
  handoff_to_human: {
    name: 'handoff_to_human',
    description: 'Escalate conversation to a human support/sales agent.',
    permission: 'tool:handoff_to_human',
    stateChanging: true,
    requiresConfirmation: false,
    timeoutMs: 4000,
    inputSchema: z.object({
      conversationId: z.number().int().positive().optional(),
      reason: z.string().min(2).max(300)
    }),
    outputSchema: z.object({
      handedOff: z.boolean(),
      reason: z.string()
    })
  },
  send_information: {
    name: 'send_information',
    description: 'Send verified product or support information snippet to customer.',
    permission: 'tool:send_information',
    stateChanging: false,
    requiresConfirmation: false,
    timeoutMs: 4000,
    inputSchema: z.object({
      topic: z.string().min(1).max(120),
      summary: z.string().min(1).max(1000)
    }),
    outputSchema: z.object({
      delivered: z.boolean(),
      topic: z.string()
    })
  }
};

/**
 * Controlled MCP / External REST Adapter — enforces SSRF guard, allowlist, and blocks SQL/code exec
 */
export async function executeControlledMcpCall({
  endpointUrl,
  method = 'POST',
  payload = {},
  allowedHosts = [],
  oauthToken = null,
  timeoutMs = 5000
}) {
  const parsed = await assertSafeExternalUrl(endpointUrl, { skipDnsLookup: process.env.NODE_ENV === 'test' });
  if (allowedHosts.length > 0 && !allowedHosts.includes(parsed.hostname.toLowerCase())) {
    const err = new Error(`Host "${parsed.hostname}" is not in the tenant MCP/REST allowlist.`);
    err.statusCode = 403;
    err.code = 'MCP_HOST_NOT_ALLOWLISTED';
    throw err;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (oauthToken) {
    headers.Authorization = `Bearer ${oauthToken}`;
  }

  const res = await fetch(parsed.toString(), {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!res.ok) {
    const err = new Error(`Controlled MCP call failed with HTTP ${res.status}`);
    err.statusCode = 502;
    throw err;
  }
  return res.json().catch(() => ({ ok: true }));
}

async function runToolImpl({ toolName, input, principal, store }) {
  const tenantId = Number(principal.tenantId);

  if (toolName === 'capture_lead') {
    const cleanPhone = String(input.phone).replace(/[^\d+]/g, '');
    const existing = store.contacts.find((c) => Number(c.business_id) === tenantId && c.phone === cleanPhone);
    if (existing) {
      return { leadId: existing.id, status: 'existing_updated', created: false };
    }
    const newId = store.contacts.length + 1;
    store.contacts.push({
      id: newId,
      business_id: tenantId,
      name: input.name,
      phone: cleanPhone,
      email: input.email || null,
      assigned_user_id: principal.userId || null,
      is_opted_in: 1,
      status: 'active',
      custom_fields: { lead_status: 'New Lead', source: input.source || 'AI Agent', notes: input.notes || '' },
      created_at: new Date().toISOString()
    });
    saveMemoryStore();
    return { leadId: newId, status: 'New Lead', created: true };
  }

  if (toolName === 'qualify_lead') {
    const lead = store.contacts.find((c) => Number(c.id) === Number(input.leadId) && Number(c.business_id) === tenantId);
    if (!lead) {
      const err = new Error('Lead not found in tenant workspace.');
      err.statusCode = 404;
      throw err;
    }
    // Resource-level check when agent updates a lead
    if (principal.role === 'agent') {
      authorizeAction({ principal, permission: 'lead:write_assigned', resource: lead });
    }
    const cf = typeof lead.custom_fields === 'object' && lead.custom_fields ? lead.custom_fields : {};
    lead.custom_fields = { ...cf, lead_status: input.qualificationStatus, qualification_score: input.score ?? 80 };
    saveMemoryStore();
    return { leadId: lead.id, qualificationStatus: input.qualificationStatus, score: input.score ?? 80 };
  }

  if (toolName === 'create_crm_lead') {
    const newId = store.contacts.length + 1;
    store.contacts.push({
      id: newId,
      business_id: tenantId,
      name: input.name,
      phone: input.phone,
      assigned_user_id: principal.userId || null,
      is_opted_in: 1,
      status: 'active',
      custom_fields: { lead_status: 'Qualified', company: input.company || '', deal_value: input.dealValue || 0, source: 'AI CRM Tool' },
      created_at: new Date().toISOString()
    });
    saveMemoryStore();
    return { leadId: newId, crmStatus: 'created' };
  }

  if (toolName === 'check_availability') {
    return {
      date: input.date,
      availableSlots: ['10:00 AM', '12:30 PM', '03:00 PM', '05:30 PM']
    };
  }

  if (toolName === 'book_callback') {
    const cbId = store.automation_callbacks.length + 1;
    store.automation_callbacks.push({
      id: cbId,
      business_id: tenantId,
      name: input.name,
      phone: input.phone,
      preferred_time: input.preferredTime,
      status: 'Callback Requested',
      created_at: new Date().toISOString()
    });
    saveMemoryStore();
    return { callbackId: cbId, status: 'Callback Requested', preferredTime: input.preferredTime };
  }

  if (toolName === 'handoff_to_human') {
    if (input.conversationId) {
      const conv = store.whatsapp_conversations.find(
        (c) => Number(c.id) === Number(input.conversationId) && Number(c.business_id) === tenantId
      );
      if (conv) {
        conv.handoff_status = 'pending_human';
        conv.handoff_reason = input.reason;
        saveMemoryStore();
      }
    }
    return { handedOff: true, reason: input.reason };
  }

  if (toolName === 'send_information') {
    return { delivered: true, topic: input.topic };
  }

  const err = new Error(`Unsupported tool "${toolName}"`);
  err.statusCode = 400;
  throw err;
}

/**
 * Centralized AI Tool Execution Entrypoint (Layer 4 + Layer 5 + Layer 6)
 */
export async function executeTool({
  toolName,
  rawInput = {},
  principal,
  agentAllowedTools = [],
  idempotencyKey = null,
  confirmed = false,
  requestId = null
}) {
  // 1. Explicit tool allowlist & registry check (never allow unrestricted SQL/code/API)
  const toolDef = TOOL_REGISTRY[toolName];
  if (!toolDef) {
    const err = new Error(`Tool "${toolName}" is not registered or is prohibited.`);
    err.statusCode = 403;
    err.code = 'TOOL_NOT_REGISTERED';
    throw err;
  }

  if (Array.isArray(agentAllowedTools) && agentAllowedTools.length > 0 && !agentAllowedTools.includes(toolName)) {
    const err = new Error(`Tool "${toolName}" is not allowlisted for this agent.`);
    err.statusCode = 403;
    err.code = 'TOOL_NOT_ALLOWLISTED';
    throw err;
  }

  // 2. Backend RBAC + Tenant authorization (never trust LLM's permission claim)
  authorizeAction({
    principal,
    permission: toolDef.permission,
    requestId
  });

  // 3. Confirmation gate for sensitive/irreversible actions
  if (toolDef.requiresConfirmation && !confirmed) {
    const err = new Error(`Tool "${toolName}" requires explicit confirmation before execution.`);
    err.statusCode = 409;
    err.code = 'CONFIRMATION_REQUIRED';
    throw err;
  }

  // 4. Strict Zod input validation
  const parsedInput = toolDef.inputSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    const err = new Error(`Invalid tool input for "${toolName}"`);
    err.statusCode = 400;
    err.code = 'TOOL_INPUT_VALIDATION_ERROR';
    err.details = parsedInput.error.errors;
    throw err;
  }

  const store = ensureToolStores();

  // 5. Idempotency check for state-changing operations
  if (toolDef.stateChanging && idempotencyKey) {
    const idemKey = `${principal.tenantId}:${toolName}:${idempotencyKey}`;
    if (store.ai_tool_idempotency[idemKey]) {
      return {
        ...store.ai_tool_idempotency[idemKey],
        idempotentReplay: true
      };
    }
  }

  // 6. Execute with timeout
  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => {
      const err = new Error(`Tool "${toolName}" timed out after ${toolDef.timeoutMs}ms`);
      err.statusCode = 504;
      err.code = 'TOOL_TIMEOUT';
      reject(err);
    }, toolDef.timeoutMs);
  });

  const rawResult = await Promise.race([
    runToolImpl({ toolName, input: parsedInput.data, principal, store }),
    timeoutPromise
  ]);

  // 7. Strict Zod output validation
  const parsedOutput = toolDef.outputSchema.parse(rawResult);

  if (toolDef.stateChanging && idempotencyKey) {
    const idemKey = `${principal.tenantId}:${toolName}:${idempotencyKey}`;
    store.ai_tool_idempotency[idemKey] = parsedOutput;
  }

  // 8. Audit trail (secrets redacted)
  store.audit_logs.unshift({
    id: store.audit_logs.length + 1,
    business_id: principal.tenantId,
    user_id: principal.userId || null,
    action: `ai_tool_${toolName}`,
    entity_type: 'AI_TOOL',
    details: redactSecrets({ requestId, toolName, input: parsedInput.data, output: parsedOutput }),
    created_at: new Date().toISOString()
  });
  saveMemoryStore();

  logStructured('info', 'ai_tool_executed', {
    requestId,
    tenantId: principal.tenantId,
    userId: principal.userId,
    toolName,
    status: 'success'
  });

  return parsedOutput;
}
