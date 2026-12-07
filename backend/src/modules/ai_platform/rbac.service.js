import { logStructured } from './requestContext.js';

/**
 * Least-privilege Role -> Permission matrix for AI Tool & Resource Execution
 */
export const ROLE_PERMISSIONS = {
  superadmin: ['*'],
  owner: [
    'agent:manage',
    'prompt:publish',
    'knowledge:manage',
    'tool:capture_lead',
    'tool:qualify_lead',
    'tool:create_crm_lead',
    'tool:check_availability',
    'tool:book_callback',
    'tool:handoff_to_human',
    'tool:send_information',
    'lead:read_all',
    'lead:write_all',
    'lead:delete_all',
    'salary:read',
    'eval:run',
    'observability:read'
  ],
  admin: [
    'agent:manage',
    'prompt:publish',
    'knowledge:manage',
    'tool:capture_lead',
    'tool:qualify_lead',
    'tool:create_crm_lead',
    'tool:check_availability',
    'tool:book_callback',
    'tool:handoff_to_human',
    'tool:send_information',
    'lead:read_all',
    'lead:write_all',
    'eval:run',
    'observability:read'
  ],
  marketer: [
    'knowledge:read',
    'tool:capture_lead',
    'tool:qualify_lead',
    'tool:create_crm_lead',
    'tool:check_availability',
    'tool:book_callback',
    'tool:handoff_to_human',
    'tool:send_information',
    'lead:read_all',
    'lead:write_assigned'
  ],
  agent: [
    'tool:capture_lead',
    'tool:qualify_lead',
    'tool:check_availability',
    'tool:book_callback',
    'tool:handoff_to_human',
    'tool:send_information',
    'lead:read_assigned',
    'lead:write_assigned'
  ],
  // Service principal for public Website Widget & incoming WhatsApp customer chats
  public_channel_service: [
    'tool:capture_lead',
    'tool:qualify_lead',
    'tool:check_availability',
    'tool:book_callback',
    'tool:handoff_to_human',
    'tool:send_information'
  ]
};

/**
 * Resolve effective execution principal:
 * - Authenticated employee uses their real role & userId (never escalated to admin).
 * - Public widget / WhatsApp customer conversation uses restricted `public_channel_service` principal.
 */
export function resolveExecutionPrincipal({ user = null, channel = 'dashboard', tenantId }) {
  const isPublicChannel = channel === 'web_widget' || channel === 'whatsapp_customer';
  if (isPublicChannel && (!user || user.isPublicVisitor)) {
    return {
      principalType: 'service_principal',
      role: 'public_channel_service',
      userId: null,
      tenantId: Number(tenantId),
      isPublicChannel: true
    };
  }
  return {
    principalType: 'authenticated_user',
    role: user?.role || 'agent',
    userId: user?.id || null,
    tenantId: Number(tenantId),
    isPublicChannel: false
  };
}

export function hasPermission(role, permission) {
  const perms = ROLE_PERMISSIONS[role] || [];
  return perms.includes('*') || perms.includes(permission);
}

/**
 * Authorize a backend AI tool or resource operation, logging the decision without secrets
 */
export function authorizeAction({
  principal,
  permission,
  resource = null,
  requestId = null
}) {
  if (!principal || !principal.tenantId) {
    logStructured('warn', 'rbac_decision', { requestId, decision: 'DENY', reason: 'missing_tenant', permission });
    const err = new Error('Tenant ownership verification failed.');
    err.statusCode = 403;
    err.code = 'FORBIDDEN_TENANT';
    throw err;
  }

  // Tenant ownership check when resource carries business_id/tenant_id
  if (resource && (resource.business_id !== undefined || resource.tenant_id !== undefined)) {
    const resTenantId = Number(resource.business_id ?? resource.tenant_id);
    if (principal.role !== 'superadmin' && resTenantId !== Number(principal.tenantId)) {
      logStructured('warn', 'rbac_decision', {
        requestId,
        decision: 'DENY',
        reason: 'cross_tenant_resource',
        tenantId: principal.tenantId,
        userId: principal.userId,
        permission
      });
      const err = new Error('Forbidden: Cross-tenant resource access denied.');
      err.statusCode = 403;
      err.code = 'FORBIDDEN_CROSS_TENANT';
      throw err;
    }
  }

  // Permission check
  if (!hasPermission(principal.role, permission)) {
    logStructured('warn', 'rbac_decision', {
      requestId,
      decision: 'DENY',
      reason: 'insufficient_role_permission',
      role: principal.role,
      tenantId: principal.tenantId,
      userId: principal.userId,
      permission
    });
    const err = new Error(`Forbidden: Role "${principal.role}" lacks permission "${permission}".`);
    err.statusCode = 403;
    err.code = 'FORBIDDEN_PERMISSION';
    throw err;
  }

  // Resource-level ownership check for assigned-only roles (e.g. Sales Executive / agent)
  if (
    resource &&
    (permission === 'lead:read_assigned' || permission === 'lead:write_assigned') &&
    principal.role === 'agent'
  ) {
    const assignedTo = resource.assigned_user_id ?? resource.owner_user_id;
    if (assignedTo && Number(assignedTo) !== Number(principal.userId)) {
      logStructured('warn', 'rbac_decision', {
        requestId,
        decision: 'DENY',
        reason: 'resource_not_assigned',
        role: principal.role,
        tenantId: principal.tenantId,
        userId: principal.userId,
        permission
      });
      const err = new Error('Forbidden: You can only access leads assigned to you.');
      err.statusCode = 403;
      err.code = 'FORBIDDEN_RESOURCE_OWNERSHIP';
      throw err;
    }
  }

  logStructured('info', 'rbac_decision', {
    requestId,
    decision: 'ALLOW',
    role: principal.role,
    tenantId: principal.tenantId,
    userId: principal.userId,
    permission
  });
  return true;
}
