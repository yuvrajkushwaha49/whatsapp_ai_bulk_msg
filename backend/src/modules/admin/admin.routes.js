import { Router } from 'express';
import * as adminService from './admin.service.js';
import * as leadManagementService from './leadManagement.service.js';
import * as platformMetaService from './platformMeta.service.js';
import * as securityService from './security.service.js';
import { companyLogoUpload } from './companyLogoUpload.js';
import { authenticate } from '../../middleware/auth.js';
import { requireSuperAdmin } from '../../middleware/tenant.js';

const router = Router();

router.use(authenticate, requireSuperAdmin, securityService.enforceAdminIpAllowlist);

router.get('/dashboard', async (req, res, next) => {
  try {
    const stats = await adminService.getSuperAdminDashboard();
    res.json({ success: true, data: stats });
  } catch (err) {
    next(err);
  }
});

router.get('/businesses', async (req, res, next) => {
  try {
    const businesses = await adminService.listAllBusinesses();
    res.json({ success: true, data: businesses });
  } catch (err) {
    next(err);
  }
});

router.post('/upload-logo', companyLogoUpload.single('logo'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No logo file uploaded.' });
    }
    const url = `/api/uploads/company-logos/${req.file.filename}`;
    res.status(201).json({
      success: true,
      message: 'Company logo uploaded successfully',
      data: {
        url,
        filename: req.file.filename
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/businesses', async (req, res, next) => {
  try {
    const result = await adminService.createBusinessWithOwner(req.body);
    res.status(201).json({
      success: true,
      message: 'Company and Owner account created successfully',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

router.get('/whatsapp-accounts', async (req, res, next) => {
  try {
    const accounts = await adminService.listAllWhatsAppAccounts();
    res.json({ success: true, data: accounts });
  } catch (err) {
    next(err);
  }
});

// Number Allocation & Approval Matrix (Users + Numbers)
router.get('/number-allocation-matrix', async (req, res, next) => {
  try {
    const data = await adminService.getNumberAllocationMatrix();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.patch('/number-allocation-matrix/toggle', async (req, res, next) => {
  try {
    const data = await adminService.setNumberAllocationEnabled(req.body?.enabled);
    res.json({
      success: true,
      message: `Client Number Allocation & Approval Matrix ${data.numberAllocationEnabled ? 'enabled' : 'disabled'}.`,
      data
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/whatsapp-accounts/:id/admin-status', async (req, res, next) => {
  try {
    const adminStatus = req.body.adminStatus || req.body.admin_status || req.body.status;
    const result = await adminService.updateWhatsAppAccountAdminStatus(req.params.id, adminStatus);
    res.json({ success: true, message: `WhatsApp account status updated to ${result.admin_status}`, data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/whatsapp-accounts/:id/reassign', async (req, res, next) => {
  try {
    const targetBusinessId = req.body.targetBusinessId !== undefined ? req.body.targetBusinessId : req.body.business_id;
    const result = await adminService.reassignWhatsAppAccount(req.params.id, targetBusinessId);
    res.json({ success: true, message: 'WhatsApp account reassigned successfully', data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/businesses/:id/status', async (req, res, next) => {
  try {
    const result = await adminService.updateBusinessStatus(req.params.id, req.body.status);
    res.json({ success: true, message: 'Business status updated', data: result });
  } catch (err) {
    next(err);
  }
});

// Get comprehensive tenant governance details
router.get('/businesses/:id', async (req, res, next) => {
  try {
    const detail = await adminService.getBusinessDetail(req.params.id);
    res.json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
});

// Update tenant governance settings (name, timezone, status, allowed numbers)
router.patch('/businesses/:id', async (req, res, next) => {
  try {
    const result = await adminService.updateBusinessGovernance(req.params.id, req.body);
    res.json({ success: true, message: 'Business governance updated successfully', data: result });
  } catch (err) {
    next(err);
  }
});

// Update company feature flags (Automation messages toggle & Automations allowed limit)
router.patch('/businesses/:id/features', async (req, res, next) => {
  try {
    const result = await adminService.updateBusinessFeatures(req.params.id, req.body);
    res.json({ success: true, message: 'Company feature settings updated', data: result });
  } catch (err) {
    next(err);
  }
});

// Delete company tenant
router.delete('/businesses/:id', async (req, res, next) => {
  try {
    const result = await adminService.deleteBusiness(req.params.id);
    res.json({ success: true, message: 'Company deleted successfully', data: result });
  } catch (err) {
    next(err);
  }
});

// Reset tenant owner password
router.post('/businesses/:id/reset-owner-password', async (req, res, next) => {
  try {
    const result = await adminService.resetBusinessOwnerPassword(req.params.id, req.body.password);
    res.json({ success: true, message: `Owner password updated for ${result.email}`, data: result });
  } catch (err) {
    next(err);
  }
});

// Impersonate / Launch Client Workspace
router.post('/impersonate/:businessId', async (req, res, next) => {
  try {
    const result = await adminService.impersonateClient(req.params.businessId);
    res.json({
      success: true,
      message: `Impersonation session created for ${result.business.name}`,
      data: result
    });
  } catch (err) {
    next(err);
  }
});

// ==============================================================================
// Super Admin Multi-Tenant Billing & Plan Control
// ==============================================================================
router.get('/billing/tenants', async (req, res, next) => {
  try {
    const tenants = await adminService.listAdminBillingTenants();
    res.json({ success: true, data: tenants });
  } catch (err) {
    next(err);
  }
});

router.get('/billing/plans', async (req, res, next) => {
  try {
    const plans = await adminService.listAdminPlans();
    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
});

router.post('/billing/plans', async (req, res, next) => {
  try {
    const created = await adminService.createSubscriptionPlan(req.body);
    res.status(201).json({ success: true, message: 'Subscription plan created successfully', data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/billing/plans/:id', async (req, res, next) => {
  try {
    const updated = await adminService.updateSubscriptionPlan(req.params.id, req.body);
    res.json({ success: true, message: 'Subscription plan updated successfully', data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/billing/plans/:id', async (req, res, next) => {
  try {
    const result = await adminService.deleteSubscriptionPlan(req.params.id);
    res.json({ success: true, message: 'Subscription plan deleted successfully', data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/billing/tenants/:businessId/plan', async (req, res, next) => {
  try {
    const { planId } = req.body;
    if (!planId) {
      return res.status(400).json({ success: false, message: 'planId is required' });
    }
    const result = await adminService.updateTenantPlan(req.params.businessId, planId);
    res.json({ success: true, message: 'Tenant plan updated successfully', data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/billing/tenants/:businessId/subscription', async (req, res, next) => {
  try {
    const result = await adminService.updateTenantSubscription(req.params.businessId, req.body);
    res.json({ success: true, message: 'Tenant subscription updated successfully', data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/businesses/:id/allowed-numbers', async (req, res, next) => {
  try {
    const allowedNumbers = req.body.allowedNumbers !== undefined ? req.body.allowedNumbers : (req.body.allowed_phone_numbers !== undefined ? req.body.allowed_phone_numbers : req.body.allowedPhoneNumbers);
    const result = await adminService.updateBusinessAllowedNumbers(req.params.id, allowedNumbers);
    res.json({ success: true, message: 'Allowed WhatsApp numbers updated successfully', data: result });
  } catch (err) {
    next(err);
  }
});

// ==============================================================================
// Super Admin Platform Meta Integration Management
// ==============================================================================
router.get('/meta-integration', async (req, res, next) => {
  try {
    const config = await platformMetaService.getPlatformMetaConfig();
    res.json({ success: true, data: config });
  } catch (err) {
    next(err);
  }
});

router.post('/meta-integration', async (req, res, next) => {
  try {
    const updated = await platformMetaService.savePlatformMetaConfig(req.body, req.user?.id);
    res.json({ success: true, message: 'Platform Meta configuration saved and encrypted at rest', data: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/meta-integration/test', async (req, res, next) => {
  try {
    const testResult = await platformMetaService.testPlatformMetaConfig(req.body || {});
    res.json({ success: true, data: testResult });
  } catch (err) {
    next(err);
  }
});

router.post('/meta-integration/profiles', async (req, res, next) => {
  try {
    const data = await platformMetaService.addMetaAppProfile(req.body || {}, req.user?.id);
    res.json({ success: true, message: 'Meta App profile verified and added', data });
  } catch (err) {
    next(err);
  }
});

router.patch('/meta-integration/profiles/:profileId', async (req, res, next) => {
  try {
    const data = await platformMetaService.updateMetaAppProfile(req.params.profileId, req.body || {});
    res.json({ success: true, message: 'Meta App profile updated', data });
  } catch (err) {
    next(err);
  }
});

router.delete('/meta-integration/profiles/:profileId', async (req, res, next) => {
  try {
    const data = await platformMetaService.deleteMetaAppProfile(req.params.profileId);
    res.json({ success: true, message: 'Meta App profile deleted', data });
  } catch (err) {
    next(err);
  }
});

router.get('/meta-integration/monitoring', async (req, res, next) => {
  try {
    const monitoring = await platformMetaService.getMetaIntegrationMonitoring();
    res.json({ success: true, data: monitoring });
  } catch (err) {
    next(err);
  }
});

// ==============================================================================
// Platform Users, Contact Requests & Global Platform Configurations
// ==============================================================================
router.get('/platform-users', async (req, res, next) => {
  try {
    const users = await adminService.listPlatformUsers();
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
});

router.get('/platform-users/:id', async (req, res, next) => {
  try {
    const userDetail = await adminService.getPlatformUserDetail(req.params.id);
    res.json({ success: true, data: userDetail });
  } catch (err) {
    next(err);
  }
});

router.patch('/platform-users/:id/nav-access', async (req, res, next) => {
  try {
    const result = await adminService.updatePlatformUserNavAccess(req.params.id, req.body?.hiddenNavItems || []);
    res.json({ success: true, message: 'User navbar & feature permissions saved', data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/platform-users/:id/token-limits', async (req, res, next) => {
  try {
    const result = await adminService.updatePlatformUserTokenLimits(req.params.id, {
      dailyTokenLimit: req.body?.dailyTokenLimit,
      weeklyTokenLimit: req.body?.weeklyTokenLimit
    });
    res.json({ success: true, message: 'User Daily & Weekly AI token limits updated', data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/platform-users/:id/status', async (req, res, next) => {
  try {
    const result = await adminService.updatePlatformUserStatus(req.params.id, req.body.status);
    res.json({ success: true, message: `User status updated to ${result.status}`, data: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/platform-users/:id', async (req, res, next) => {
  try {
    const result = await adminService.deletePlatformUser(req.params.id);
    res.json({ success: true, message: 'User deleted successfully', data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/contact-requests', async (req, res, next) => {
  try {
    const requests = await adminService.listAllContactRequests();
    res.json({ success: true, data: requests });
  } catch (err) {
    next(err);
  }
});

router.post('/contact-requests', async (req, res, next) => {
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const created = await adminService.createContactRequest({
      ...req.body,
      ip_address: req.body.ip_address || ip,
      city: req.body.city || req.headers['cf-ipcity'] || req.headers['x-vercel-ip-city'] || null,
      user_agent: req.body.user_agent || req.headers['user-agent'] || null
    });
    res.status(201).json({ success: true, message: 'Contact request created', data: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/contact-requests/:id/status', async (req, res, next) => {
  try {
    const result = await adminService.updateContactRequestStatus(req.params.id, req.body.status);
    res.json({ success: true, message: 'Contact request status updated', data: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/contact-requests/:id', async (req, res, next) => {
  try {
    const result = await adminService.deleteContactRequest(req.params.id);
    res.json({ success: true, message: 'Contact request deleted', data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/platform-settings', async (req, res, next) => {
  try {
    const settings = await adminService.getPlatformSettings();
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
});

router.put('/platform-settings', async (req, res, next) => {
  try {
    const updated = await adminService.savePlatformSettings(req.body);
    res.json({ success: true, message: 'Platform settings saved successfully', data: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/system-health', async (req, res, next) => {
  try {
    const health = await adminService.getSystemHealthStatus();
    res.json({ success: true, data: health });
  } catch (err) {
    next(err);
  }
});

router.get('/webhooks-status', async (req, res, next) => {
  try {
    const webhookStatus = await adminService.getWebhookStatus();
    res.json({ success: true, data: webhookStatus });
  } catch (err) {
    next(err);
  }
});

router.post('/email-test', async (req, res, next) => {
  try {
    const result = await adminService.sendTestEmail(req.body?.to);
    res.json({ success: true, message: `Test email sent to ${result.to}`, data: result });
  } catch (err) {
    if (err.status === 400) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
});

router.get('/lead-management', async (req, res, next) => {
  try {
    const businessId = req.query.businessId ? Number(req.query.businessId) : null;
    const data = await leadManagementService.getLeadManagementConfig(businessId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.put('/lead-management', async (req, res, next) => {
  try {
    const businessId = req.body?.businessId ? Number(req.body.businessId) : null;
    const data = await leadManagementService.saveLeadManagementConfig({
      businessId,
      statuses: req.body?.statuses,
      sources: req.body?.sources,
      captureKeywords: req.body?.captureKeywords
    });
    res.json({ success: true, message: 'Lead management configuration saved', data });
  } catch (err) {
    next(err);
  }
});

router.get('/lead-management/captured', async (req, res, next) => {
  try {
    const businessId = req.query.businessId ? Number(req.query.businessId) : null;
    const leads = await leadManagementService.listCapturedLeads(businessId);
    res.json({ success: true, data: leads });
  } catch (err) {
    next(err);
  }
});

router.get('/security/overview', async (req, res, next) => {
  try {
    const overview = await securityService.getSecurityOverview();
    res.json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
});

router.post('/security/force-logout-all', async (req, res, next) => {
  try {
    const result = await securityService.forceLogoutAllSessions();
    res.json({
      success: true,
      message: 'All active user sessions have been invalidated.',
      data: result
    });
  } catch (err) {
    next(err);
  }
});

export default router;
