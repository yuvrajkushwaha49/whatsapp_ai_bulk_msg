import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as adminService from '../src/modules/admin/admin.service.js';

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
  });

  it('4. updates company profile fields via updateBusinessGovernance', async () => {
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
  });

  it('5. deletes company tenant cleanly via deleteBusiness', async () => {
    const deleted = await adminService.deleteBusiness(createdBizId);
    assert.strictEqual(deleted.deleted, true);

    const list = await adminService.listAllBusinesses();
    const found = list.find(b => Number(b.id) === Number(createdBizId));
    assert.strictEqual(found, undefined);
  });
});
