/**
 * Multi-Tenant and RBAC Authorization Middleware
 */

export function requireTenant(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: { message: 'Authentication required.', code: 'UNAUTHORIZED' }
    });
  }

  // Only SuperAdmin may target another tenant via x-tenant-id header
  const targetBusinessHeader = req.headers['x-tenant-id'];
  if (targetBusinessHeader !== undefined && targetBusinessHeader !== '') {
    const requestedBizId = Number(targetBusinessHeader);
    if (req.user.role === 'superadmin') {
      if (!Number.isInteger(requestedBizId) || requestedBizId <= 0) {
        return res.status(400).json({
          success: false,
          error: { message: 'Invalid x-tenant-id header.', code: 'INVALID_TENANT_ID' }
        });
      }
      req.businessId = requestedBizId;
      return next();
    }
    if (requestedBizId !== Number(req.businessId)) {
      return res.status(403).json({
        success: false,
        error: { message: 'Cross-tenant access denied.', code: 'CROSS_TENANT_ACCESS_DENIED' }
      });
    }
  }

  // Superadmin has global access across tenants: default to Business #1 if no tenant assigned
  if (req.user.role === 'superadmin' && !req.businessId) {
    req.businessId = 1;
    return next();
  }

  // Non-superadmin users MUST belong to a verified tenant
  if (!req.businessId) {
    return res.status(403).json({
      success: false,
      error: { message: 'Tenant context is required for this operation.', code: 'TENANT_CONTEXT_MISSING' }
    });
  }

  next();
}

export function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'superadmin') {
    return res.status(403).json({
      success: false,
      error: { message: 'Access denied. Super Administrator privileges required.', code: 'FORBIDDEN_SUPERADMIN' }
    });
  }
  next();
}

/**
 * Role-Based Access Control matrix
 * Roles: owner, admin, marketer, agent, superadmin
 */
const ROLE_HIERARCHY = {
  superadmin: ['superadmin', 'owner', 'admin', 'marketer', 'agent'],
  owner: ['owner', 'admin', 'marketer', 'agent'],
  admin: ['admin', 'marketer', 'agent'],
  marketer: ['marketer', 'agent'],
  agent: ['agent']
};

export function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { message: 'Authentication required.', code: 'UNAUTHORIZED' }
      });
    }

    if (req.user.role === 'superadmin') {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          message: `Permission denied. Your role (${req.user.role}) does not have permission to perform this action.`,
          code: 'FORBIDDEN_ROLE',
          requiredRoles: allowedRoles
        }
      });
    }

    next();
  };
}

export default {
  requireTenant,
  requireSuperAdmin,
  requireRole
};
