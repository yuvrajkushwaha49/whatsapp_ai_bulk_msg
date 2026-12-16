import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { ensureLeadsTable } from '../admin/leadManagement.service.js';
import { emitToTenant } from '../../socket.js';
import logger from '../../utils/logger.js';

/**
 * Resolve existing contact in CRM or create a new one without duplicating
 */
export async function resolveOrCreateCallContact({ businessId, phone, name = null, email = null }) {
  const numBizId = Number(businessId);
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return { contactId: null, leadId: null };

  const last10 = digits.slice(-10);

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.contacts) store.contacts = [];
    if (!store.leads) store.leads = [];
    let contact = store.contacts.find(
      (c) => Number(c.business_id) === numBizId && String(c.phone || '').replace(/\D/g, '').endsWith(last10)
    );
    if (!contact) {
      contact = {
        id: Date.now(),
        business_id: numBizId,
        phone: digits,
        name: name || `Caller ${last10.slice(-4)}`,
        first_name: (name || `Caller ${last10.slice(-4)}`).split(' ')[0],
        email: email || null,
        status: 'active',
        custom_fields: { source: 'AI Calling' }
      };
      store.contacts.push(contact);
      saveMemoryStore();
    }
    const lead = store.leads.find(
      (l) => Number(l.business_id) === numBizId && String(l.customer_phone || '').replace(/\D/g, '').endsWith(last10)
    );
    return { contactId: contact.id, leadId: lead?.id || null };
  }

  const existingContacts = await executeQuery(
    `SELECT id, name, email FROM contacts
     WHERE business_id = ? AND REPLACE(REPLACE(phone, '+', ''), ' ', '') LIKE ?
     LIMIT 1`,
    [numBizId, `%${last10}`]
  );

  let contactId = existingContacts?.[0]?.id || null;
  if (!contactId) {
    const displayName = name || `Caller ${last10.slice(-4)}`;
    const ins = await executeQuery(
      `INSERT INTO contacts (business_id, phone, name, first_name, email, status, custom_fields, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, NOW(), NOW())`,
      [
        numBizId,
        digits,
        displayName,
        displayName.split(' ')[0],
        email || null,
        JSON.stringify({ source: 'AI Calling' })
      ]
    );
    contactId = ins.insertId;
  } else if (name || email) {
    await executeQuery(
      `UPDATE contacts
       SET name = COALESCE(NULLIF(?, ''), name),
           email = COALESCE(NULLIF(?, ''), email),
           updated_at = NOW()
       WHERE id = ?`,
      [name || '', email || '', contactId]
    ).catch(() => {});
  }

  await ensureLeadsTable();
  const leadRows = await executeQuery(
    `SELECT id FROM leads WHERE business_id = ? AND REPLACE(REPLACE(customer_phone, '+', ''), ' ', '') LIKE ? LIMIT 1`,
    [numBizId, `%${last10}`]
  );
  return { contactId, leadId: leadRows?.[0]?.id || null };
}

/**
 * Synchronize call outcome, summary, and extracted customer info back into existing CRM (contacts & leads)
 */
export async function syncCallToCrm({
  businessId,
  callId,
  agentName = 'AI Calling Agent',
  phone,
  extraction = {},
  summary = '',
  outcome = 'completed'
}) {
  const numBizId = Number(businessId);
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;

  const { contactId } = await resolveOrCreateCallContact({
    businessId: numBizId,
    phone: digits,
    name: extraction.customer_name || null,
    email: extraction.customer_email || null
  });

  const leadStatus = outcome === 'callback_requested'
    ? 'Callback Requested'
    : outcome === 'qualified' || extraction.intent === 'buy'
      ? 'Followup'
      : 'New Lead';

  const displayName = extraction.customer_name || `Caller ${digits.slice(-4)}`;
  const notesText = [
    summary,
    extraction.requirement ? `Requirement: ${extraction.requirement}` : '',
    extraction.budget ? `Budget: ${extraction.budget}` : '',
    extraction.appointment_time ? `Appointment: ${extraction.appointment_time}` : ''
  ].filter(Boolean).join(' | ').slice(0, 480);

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.leads) store.leads = [];
    let lead = store.leads.find(
      (l) => Number(l.business_id) === numBizId && String(l.customer_phone) === digits
    );
    if (lead) {
      lead.customer_name = extraction.customer_name || lead.customer_name;
      lead.status = leadStatus;
      lead.source = 'AI Calling';
      lead.last_message = notesText || lead.last_message;
      lead.updated_at = new Date().toISOString();
    } else {
      lead = {
        id: Date.now(),
        business_id: numBizId,
        contact_id: contactId,
        customer_name: displayName,
        customer_phone: digits,
        status: leadStatus,
        source: 'AI Calling',
        matched_keyword: agentName,
        last_message: notesText,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      store.leads.push(lead);
    }
    saveMemoryStore();
    return lead;
  }

  await ensureLeadsTable();
  await executeQuery(
    `INSERT INTO leads
      (business_id, contact_id, customer_name, customer_phone, status, source, matched_keyword, last_message, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'AI Calling', ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       customer_name = IF(VALUES(customer_name) NOT LIKE 'Caller %', VALUES(customer_name), customer_name),
       status = VALUES(status),
       source = 'AI Calling',
       matched_keyword = VALUES(matched_keyword),
       last_message = COALESCE(NULLIF(VALUES(last_message), ''), last_message),
       updated_at = NOW()`,
    [
      numBizId,
      contactId,
      displayName,
      digits,
      leadStatus,
      String(agentName).slice(0, 100),
      notesText
    ]
  );

  const rows = await executeQuery(
    'SELECT * FROM leads WHERE business_id = ? AND customer_phone = ? LIMIT 1',
    [numBizId, digits]
  );
  const lead = rows?.[0] || null;

  if (callId && lead?.id) {
    await executeQuery('UPDATE ai_calls SET contact_id = ?, lead_id = ? WHERE id = ?', [
      contactId,
      lead.id,
      Number(callId)
    ]).catch(() => {});
  }

  try {
    if (lead) emitToTenant(numBizId, 'lead:captured', { lead });
  } catch (err) {
    logger.warn(`[CallingCRM] Socket emit skipped: ${err.message}`);
  }

  return lead;
}
