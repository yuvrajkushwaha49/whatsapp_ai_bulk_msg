import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { ensureLeadsTable } from '../admin/leadManagement.service.js';
import { emitToTenant } from '../../socket.js';
import logger from '../../utils/logger.js';

function extractPhoneFromTexts(texts = []) {
  for (const raw of texts) {
    const str = String(raw || '');
    // Match 10 to 15 digit phone numbers (supports +91, spaces, dashes)
    const match = str.match(/(?:\+?\d[\d\s\-()]{8,16}\d)/);
    if (match) {
      const digits = match[0].replace(/\D/g, '');
      if (digits.length >= 10 && digits.length <= 15) {
        return digits;
      }
    }
  }
  return null;
}

function extractEmailFromTexts(texts = []) {
  for (const raw of texts) {
    const match = String(raw || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (match) return match[0].toLowerCase();
  }
  return null;
}

function extractNameFromTexts(texts = [], conversationHistory = []) {
  for (const raw of texts) {
    const str = String(raw || '').trim();
    const explicit = str.match(/(?:my name is|i am|i'm|this is|name\s*[:\-])\s*([A-Za-z][A-Za-z\s]{1,35})/i);
    if (explicit && explicit[1]) {
      return explicit[1].trim().split(/\s+/).slice(0, 3).join(' ');
    }
  }

  // Check if user replied with a short name right after assistant asked for name
  for (let i = 1; i < conversationHistory.length; i++) {
    const prev = conversationHistory[i - 1];
    const curr = conversationHistory[i];
    if (
      prev?.role === 'assistant' &&
      /name/i.test(prev.content || '') &&
      curr?.role === 'user'
    ) {
      const candidate = String(curr.content || '')
        .replace(/(?:\+?\d[\d\s\-()]{8,16}\d)/g, '')
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '')
        .trim();
      if (/^[A-Za-z][A-Za-z\s]{1,30}$/.test(candidate) && candidate.split(/\s+/).length <= 3) {
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Automatically capture/update a lead in Lead Management when a customer shares
 * contact details (phone/name/email) while chatting with an AI Agent.
 * Always sets source = 'AI Agent'.
 */
export async function captureAiAgentLead({
  tenantId,
  agentId,
  agentName = 'AI Agent',
  conversationId = null,
  conversationHistory = [],
  currentMessage = ''
}) {
  const numBusinessId = Number(tenantId);
  if (!numBusinessId) return null;

  const userTexts = [
    String(currentMessage || ''),
    ...conversationHistory.filter((h) => h.role === 'user').map((h) => h.content).reverse()
  ];

  let customerPhone = extractPhoneFromTexts(userTexts);
  const customerEmail = extractEmailFromTexts(userTexts);
  const extractedName = extractNameFromTexts(userTexts, conversationHistory);

  // If this is a live WhatsApp conversation and no phone was typed, try conversation phone
  if (!customerPhone && conversationId && !isUsingFallback()) {
    try {
      const convRows = await executeQuery(
        'SELECT customer_phone, customer_name FROM whatsapp_conversations WHERE id = ? AND business_id = ? LIMIT 1',
        [Number(conversationId), numBusinessId]
      );
      if (convRows?.[0]?.customer_phone) {
        customerPhone = String(convRows[0].customer_phone).replace(/\D/g, '');
      }
    } catch (_) {}
  }

  // Only create a Lead Manager entry once we have a phone number
  if (!customerPhone) return null;

  const customerName = extractedName || `Lead ${customerPhone.slice(-4)}`;
  const requirementSummary = userTexts
    .slice()
    .reverse()
    .filter(Boolean)
    .join(' | ')
    .slice(0, 480);

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.leads) store.leads = [];
    const existing = store.leads.find(
      (l) => Number(l.business_id) === numBusinessId && String(l.customer_phone) === String(customerPhone)
    );
    const nowIso = new Date().toISOString();
    if (existing) {
      if (extractedName && (!existing.customer_name || existing.customer_name.startsWith('Lead '))) {
        existing.customer_name = extractedName;
      }
      existing.source = 'AI Agent';
      existing.last_message = requirementSummary;
      existing.updated_at = nowIso;
      saveMemoryStore();
      return existing;
    }

    const created = {
      id: Date.now(),
      business_id: numBusinessId,
      contact_id: null,
      conversation_id: conversationId || null,
      whatsapp_account_id: null,
      customer_name: customerName,
      customer_phone: customerPhone,
      status: 'New Lead',
      source: 'AI Agent',
      matched_keyword: agentName,
      last_message: requirementSummary,
      created_at: nowIso,
      updated_at: nowIso
    };
    store.leads.push(created);
    saveMemoryStore();
    return created;
  }

  await ensureLeadsTable();

  // Upsert contact if not already present
  let contactId = null;
  try {
    const existingContacts = await executeQuery(
      'SELECT id, name, first_name, email FROM contacts WHERE business_id = ? AND phone = ? LIMIT 1',
      [numBusinessId, customerPhone]
    );
    if (existingContacts?.[0]) {
      contactId = existingContacts[0].id;
      if (extractedName || customerEmail) {
        await executeQuery(
          `UPDATE contacts
           SET name = COALESCE(NULLIF(?, ''), name),
               first_name = COALESCE(NULLIF(?, ''), first_name),
               email = COALESCE(NULLIF(?, ''), email),
               updated_at = NOW()
           WHERE id = ?`,
          [extractedName || '', extractedName ? extractedName.split(' ')[0] : '', customerEmail || '', contactId]
        ).catch(() => {});
      }
    } else {
      const insContact = await executeQuery(
        `INSERT INTO contacts (business_id, phone, name, first_name, email, status, custom_fields, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, NOW(), NOW())`,
        [
          numBusinessId,
          customerPhone,
          customerName,
          customerName.split(' ')[0],
          customerEmail || null,
          JSON.stringify({ source: 'AI Agent', lead_status: 'New Lead' })
        ]
      );
      contactId = insContact?.insertId || null;
    }
  } catch (err) {
    logger.warn(`[AiLeadCapture] Contact upsert skipped: ${err.message}`);
  }

  await executeQuery(
    `INSERT INTO leads
      (business_id, contact_id, conversation_id, whatsapp_account_id, customer_name, customer_phone, status, source, matched_keyword, last_message, created_at, updated_at)
     VALUES (?, ?, ?, NULL, ?, ?, 'New Lead', 'AI Agent', ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       customer_name = IF(VALUES(customer_name) NOT LIKE 'Lead %', VALUES(customer_name), customer_name),
       source = 'AI Agent',
       matched_keyword = COALESCE(VALUES(matched_keyword), matched_keyword),
       last_message = VALUES(last_message),
       updated_at = NOW()`,
    [
      numBusinessId,
      contactId,
      conversationId || null,
      customerName,
      customerPhone,
      String(agentName || `Agent #${agentId}`).slice(0, 100),
      requirementSummary
    ]
  );

  const rows = await executeQuery(
    'SELECT * FROM leads WHERE business_id = ? AND customer_phone = ? LIMIT 1',
    [numBusinessId, customerPhone]
  );
  const leadRecord = rows?.[0] || null;

  if (leadRecord) {
    try {
      emitToTenant(numBusinessId, 'lead:captured', { lead: leadRecord });
    } catch (_) {}
  }

  return leadRecord;
}
