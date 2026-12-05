import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as adminService from '../src/modules/admin/admin.service.js';
import { recordWebhookAttempt } from '../src/modules/webhooks/webhooks.controller.js';
import * as leadManagementService from '../src/modules/admin/leadManagement.service.js';
import * as securityService from '../src/modules/admin/security.service.js';
import * as metaSetupService from '../src/modules/whatsapp/metaSetup.service.js';

describe('Super Admin All Company Module', () => {
  const uniqueSuffix = Date.now();
  let createdBizId = null;

  it('1. rejects missing required company fields with 400 error', async () => {
    await assert.rejects(
      () => adminService.createBusinessWithOwner({
        businessName: 'Incomplete Co',
        email: `incomplete-${uniqueSuffix}@example.com`,
        name: 'Test Owner',
        password: 'Password@123'
      }),
      (err) => err.statusCode === 400 && err.message.includes('GST Number')
    );
  });

  it('2. creates a new company with complete profile details and owner account', async () => {
    const res = await adminService.createBusinessWithOwner({
      companyName: `Kushwaha Tech ${uniqueSuffix}`,
      companyEmail: `contact-${uniqueSuffix}@kushwahatech.in`,
      phone: '+91 98765 43210',
      gstNumber: '07aabcu9603r1zm',
      website: 'https://kushwahatech.in',
      logoUrl: '/api/uploads/company-logos/sample-logo.png',
      address: 'Plot 42, Okhla Industrial Area Phase 3',
      country: 'India',
      state: 'Delhi',
      city: 'New Delhi',
      postalCode: '110020',
      description: 'Enterprise WhatsApp commerce solutions',
      name: 'Yuvraj Kushwaha',
      ownerEmail: `owner-${uniqueSuffix}@kushwahatech.in`,
      password: 'Password@123'
    });

    assert.ok(res.business?.id);
    createdBizId = res.business.id;
    assert.strictEqual(res.business.email, `contact-${uniqueSuffix}@kushwahatech.in`);
    assert.strictEqual(res.business.phone, '+91 98765 43210');
    assert.strictEqual(res.business.gst_number, '07AABCU9603R1ZM');
    assert.strictEqual(res.business.website, 'https://kushwahatech.in');
    assert.strictEqual(res.business.logo_url, '/api/uploads/company-logos/sample-logo.png');
    assert.strictEqual(res.business.address, 'Plot 42, Okhla Industrial Area Phase 3');
    assert.strictEqual(res.business.country, 'India');
    assert.strictEqual(res.business.state, 'Delhi');
    assert.strictEqual(res.business.city, 'New Delhi');
    assert.strictEqual(res.business.postal_code, '110020');
    assert.strictEqual(res.business.description, 'Enterprise WhatsApp commerce solutions');
    assert.strictEqual(res.owner.email, `owner-${uniqueSuffix}@kushwahatech.in`);
  });

  it('3. exposes new company profile in listAllBusinesses and getBusinessDetail', async () => {
    const list = await adminService.listAllBusinesses();
    const listed = list.find(b => Number(b.id) === Number(createdBizId));
    assert.ok(listed);
    assert.strictEqual(listed.gst_number, '07AABCU9603R1ZM');
    assert.strictEqual(listed.city, 'New Delhi');
    assert.strictEqual(listed.email_verified, true);
    assert.ok(listed.last_activity_at);

    const detail = await adminService.getBusinessDetail(createdBizId);
    assert.strictEqual(detail.business.phone, '+91 98765 43210');
    assert.strictEqual(detail.business.logo_url, '/api/uploads/company-logos/sample-logo.png');
    assert.strictEqual(detail.business.automation_enabled, true);
    assert.strictEqual(detail.business.automations_limit, 5);
    assert.ok(detail.metrics && typeof detail.metrics.membersCount === 'number');
    assert.ok(Array.isArray(detail.campaigns));
    assert.ok(Array.isArray(detail.templates));
    assert.ok(Array.isArray(detail.leads));
  });

  it('4. updates company profile fields and feature flags', async () => {
    const updated = await adminService.updateBusinessGovernance(createdBizId, {
      city: 'Noida',
      state: 'Uttar Pradesh',
      postal_code: '201301',
      description: 'Updated company description'
    });

    assert.strictEqual(updated.business.city, 'Noida');
    assert.strictEqual(updated.business.state, 'Uttar Pradesh');
    assert.strictEqual(updated.business.postal_code, '201301');
    assert.strictEqual(updated.business.description, 'Updated company description');

    const featuresUpdated = await adminService.updateBusinessFeatures(createdBizId, {
      automation_enabled: false,
      automations_limit: 12
    });
    assert.strictEqual(featuresUpdated.automation_enabled, false);
    assert.strictEqual(featuresUpdated.automations_limit, 12);

    const detailAfter = await adminService.getBusinessDetail(createdBizId);
    assert.strictEqual(detailAfter.business.automation_enabled, false);
    assert.strictEqual(detailAfter.business.automations_limit, 12);
  });

  it('5. exposes platform users, contact requests CRUD, and persists platform settings', async () => {
    const users = await adminService.listPlatformUsers();
    assert.ok(Array.isArray(users));
    assert.ok(users.length > 0);

    const createdReq = await adminService.createContactRequest({
      email: 'visitor@acme.com',
      subject: 'Enterprise Pricing Inquiry',
      description: 'Need quote for 50k monthly messages',
      ip_address: '103.21.244.0',
      city: 'Chandigarh',
      user_agent: 'Mozilla/5.0'
    });
    assert.ok(createdReq.id);
    assert.strictEqual(createdReq.email, 'visitor@acme.com');
    assert.strictEqual(createdReq.status, 'pending');

    const requests = await adminService.listAllContactRequests();
    assert.ok(requests.some(r => Number(r.id) === Number(createdReq.id)));

    await adminService.updateContactRequestStatus(createdReq.id, 'resolved');
    const updatedReqs = await adminService.listAllContactRequests();
    assert.strictEqual(updatedReqs.find(r => Number(r.id) === Number(createdReq.id)).status, 'resolved');

    const deletedReq = await adminService.deleteContactRequest(createdReq.id);
    assert.strictEqual(deletedReq.deleted, true);

    const savedSettings = await adminService.savePlatformSettings({
      general: { platformName: 'Aiveexa Test Platform' }
    });
    assert.strictEqual(savedSettings.general.platformName, 'Aiveexa Test Platform');

    const loadedSettings = await adminService.getPlatformSettings();
    assert.strictEqual(loadedSettings.general.platformName, 'Aiveexa Test Platform');

    const health = await adminService.getSystemHealthStatus();
    assert.ok(health.scheduler && health.scheduler.status);
    assert.ok(health.queue && typeof health.queue.failedJobs === 'number');
    assert.ok(health.backup && health.backup.status);

    recordWebhookAttempt({
      status: 'success',
      httpStatus: 200,
      eventType: 'whatsapp_business_account',
      error: null
    });
    const whStatus = await adminService.getWebhookStatus();
    assert.strictEqual(whStatus.status, 'success');
    assert.strictEqual(whStatus.lastEventType, 'whatsapp_business_account');
    assert.strictEqual(whStatus.lastHttpStatus, 200);
    assert.ok(whStatus.webhookCallbackUrl);
    assert.ok(whStatus.webhookVerifyToken);

    const savedEmailSettings = await adminService.savePlatformSettings({
      email: {
        provider: 'Brevo',
        apiKey: 'xkeysib-unit-test-secret-key',
        smtpUsername: 'aiwavo9@gmail.com',
        fromEmail: 'aiwavo9@gmail.com',
        fromName: 'Aiwavo',
        verificationLinkExpiryMinutes: 1440,
        queueEmails: false
      }
    });
    assert.strictEqual(savedEmailSettings.email.apiKeyConfigured, true);
    assert.strictEqual(savedEmailSettings.email.apiKey, undefined);
    const rawEmailCfg = await adminService.getRawEmailConfig();
    assert.strictEqual(rawEmailCfg.apiKey, 'xkeysib-unit-test-secret-key');
    await assert.rejects(() => adminService.sendTestEmail('not-an-email'), { status: 400 });

    // Lead Management config + keyword auto-capture test
    const defaultLm = await leadManagementService.getLeadManagementConfig();
    assert.strictEqual(defaultLm.config.statuses.length, 7);
    assert.strictEqual(defaultLm.config.sources.length, 6);
    assert.strictEqual(defaultLm.config.captureKeywords.length, 7);

    const noMatch = await leadManagementService.captureLeadFromInboundMessage({
      businessId: createdBizId,
      contact: { id: 901, first_name: 'Rohan', last_name: 'Verma', phone: '+919900112233', tags: [] },
      messageText: 'Hello good morning'
    });
    assert.strictEqual(noMatch.captured, false);

    const matched = await leadManagementService.captureLeadFromInboundMessage({
      businessId: createdBizId,
      contact: { id: 901, first_name: 'Rohan', last_name: 'Verma', phone: '+919900112233', tags: [] },
      messageText: 'Can you send me the PRICE list?'
    });
    assert.strictEqual(matched.captured, true);
    assert.strictEqual(matched.matchedKeyword, 'price');
    assert.strictEqual(matched.lead.status, 'Grey Lead');
    assert.strictEqual(matched.lead.source, 'WhatsApp');

    const capturedList = await leadManagementService.listCapturedLeads(createdBizId);
    assert.ok(capturedList.some((l) => l.customer_phone === '+919900112233' && l.status === 'Grey Lead'));

    // Security policy enforcement tests
    assert.throws(
      () => securityService.validatePasswordAgainstPolicy('weakpass', { minPasswordLength: 8, requireStrongPassword: true }),
      { code: 'WEAK_PASSWORD' }
    );
    assert.doesNotThrow(() =>
      securityService.validatePasswordAgainstPolicy('StrongPass1!', { minPasswordLength: 8, requireStrongPassword: true })
    );

    const testPolicy = { maxFailedLoginAttempts: 2, lockoutDurationMinutes: 10 };
    securityService.recordFailedLogin('lock@example.com', '1.2.3.4', testPolicy);
    securityService.recordFailedLogin('lock@example.com', '1.2.3.4', testPolicy);
    assert.throws(
      () => securityService.checkLoginLockout('lock@example.com', '1.2.3.4', testPolicy),
      { code: 'ACCOUNT_LOCKED', statusCode: 429 }
    );
    securityService.clearAllSecurityTrackers();

    await adminService.savePlatformSettings({ security: { allowClientImpersonation: false } });
    await assert.rejects(() => adminService.impersonateClient(createdBizId), { statusCode: 403 });
    await adminService.savePlatformSettings({ security: { allowClientImpersonation: true } });

    const beforeOverview = await securityService.getSecurityOverview();
    const logoutRes = await securityService.forceLogoutAllSessions();
    assert.strictEqual(logoutRes.tokenVersion, beforeOverview.health.tokenVersion + 1);

    // Number Allocation & Approval Matrix ON/OFF toggle test
    await adminService.setNumberAllocationEnabled(false);
    assert.strictEqual(await adminService.getNumberAllocationEnabled(), false);
    const readinessWhenOff = await metaSetupService.checkClientReadiness(createdBizId);
    assert.strictEqual(readinessWhenOff.allocationEnforced, false);
    assert.strictEqual(readinessWhenOff.hasAllocatedNumbers, true);

    await adminService.setNumberAllocationEnabled(true);
    assert.strictEqual(await adminService.getNumberAllocationEnabled(), true);
    const readinessWhenOn = await metaSetupService.checkClientReadiness(createdBizId);
    assert.strictEqual(readinessWhenOn.allocationEnforced, true);
  });

  it('6. deletes company tenant cleanly via deleteBusiness', async () => {
    const deleted = await adminService.deleteBusiness(createdBizId);
    assert.strictEqual(deleted.deleted, true);

    const list = await adminService.listAllBusinesses();
    const found = list.find(b => Number(b.id) === Number(createdBizId));
    assert.strictEqual(found, undefined);
  });

  it('7. creates company using only Add Company page fields (auto-generates owner name & password)', async () => {
    const autoCreated = await adminService.createBusinessWithOwner({
      companyName: `AutoOwner Co ${uniqueSuffix}`,
      email: `auto-${uniqueSuffix}@example.in`,
      phone: '9876501234',
      gstNumber: '27aabcu9603r1z5',
      website: 'https://example.com',
      logoUrl: '/api/uploads/company-logos/sample.png',
      address: '10 MG Road',
      country: 'India',
      state: 'Maharashtra',
      city: 'Pune',
      postalCode: '411001',
      description: 'Quick company provision'
    });

    assert.ok(autoCreated.business?.id);
    assert.strictEqual(autoCreated.owner.name, `AutoOwner Co ${uniqueSuffix}`);
    assert.strictEqual(autoCreated.owner.email, `auto-${uniqueSuffix}@example.in`);
    assert.ok(autoCreated.generatedPassword && autoCreated.generatedPassword.startsWith('Pass@'));

    await adminService.updatePlatformUserStatus(autoCreated.owner.id, 'suspended');
    const afterSuspend = (await adminService.listPlatformUsers()).find(u => Number(u.id) === Number(autoCreated.owner.id));
    assert.strictEqual(afterSuspend.status, 'suspended');

    const delUser = await adminService.deletePlatformUser(autoCreated.owner.id);
    assert.strictEqual(delUser.deleted, true);

    await adminService.deleteBusiness(autoCreated.business.id);
  });
});
