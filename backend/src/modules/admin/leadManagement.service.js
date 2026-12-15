import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { emitToTenant } from '../../socket.js';
import { createNotification } from '../notifications/notifications.service.js';
import logger from '../../utils/logger.js';

export const DEFAULT_LEAD_MANAGEMENT = {
  statuses: [
    { id: 'status_new_lead', key: 'new_lead', name: 'New Lead', color: '#2563eb', order: 0, locked: true },
    { id: 'status_grey_lead', key: 'grey_lead', name: 'Grey Lead', color: '#94a3b8', order: 1, locked: true },
    { id: 'status_followup', key: 'followup', name: 'Followup', color: '#f59e0b', order: 2, locked: false },
    { id: 'status_converted', key: 'converted', name: 'Converted', color: '#10b981', order: 3, locked: true, hasCheck: true },
    { id: 'status_not_interested', key: 'not_interested', name: 'Not Interested', color: '#ef4444', order: 4, locked: false },
    { id: 'status_dead_lead', key: 'dead_lead', name: 'Dead Lead', color: '#475569', order: 5, locked: false },
    { id: 'status_callback', key: 'callback_requested', name: 'Callback Requested', color: '#f97316', order: 6, locked: true }
  ],
  sources: [
    { id: 'source_facebook', key: 'facebook', name: 'Facebook', order: 0, locked: false },
    { id: 'source_whatsapp', key: 'whatsapp', name: 'WhatsApp', order: 1, locked: true },
    { id: 'source_top10', key: 'top10suppliers', name: 'top10suppliers.com', order: 2, locked: false },
    { id: 'source_pharma', key: 'pharmahopper', name: 'pharmahopper.com', order: 3, locked: false },
    { id: 'source_indiamart', key: 'indiamart', name: 'indiamart.com', order: 4, locked: false },
    { id: 'source_direct', key: 'direct_website', name: 'Direct/Website', order: 5, locked: false },
    { id: 'source_ai_agent', key: 'ai_agent', name: 'AI Agent', order: 6, locked: true }
  ],
  captureKeywords: [
    { id: 'kw_interested', name: 'interested', order: 0 },
    { id: 'kw_price', name: 'price', order: 1 },
    { id: 'kw_rate', name: 'rate', order: 2 },
    { id: 'kw_quotation', name: 'quotation', order: 3 },
    { id: 'kw_details', name: 'details', order: 4 },
    { id: 'kw_call_me', name: 'call me', order: 5 },
    { id: 'kw_helpful', name: 'helpful', order: 6 }
  ]
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_LEAD_MANAGEMENT));
}

async function readAllLeadConfigs() {
  let stored = {};
  if (isUsingFallback()) {
    const store = getMemoryStore();
    stored = store.platform_settings?.leadManagement || {};
  } else {
    try {
      await executeQuery(`
        CREATE TABLE IF NOT EXISTS platform_settings (
          id INT UNSIGNED PRIMARY KEY DEFAULT 1,
          settings_json JSON NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      const rows = await executeQuery('SELECT settings_json FROM platform_settings WHERE id = 1 LIMIT 1');
      if (rows?.[0]?.settings_json) {
        const parsed = typeof rows[0].settings_json === 'string'
          ? JSON.parse(rows[0].settings_json)
          : rows[0].settings_json;
        stored = parsed?.leadManagement || {};
      }
    } catch (_) {}
  }

  const defaults = {
    statuses: Array.isArray(stored.defaults?.statuses) ? stored.defaults.statuses : cloneDefaults().statuses,
    sources: Array.isArray(stored.defaults?.sources) ? stored.defaults.sources : cloneDefaults().sources,
    captureKeywords: Array.isArray(stored.defaults?.captureKeywords) ? stored.defaults.captureKeywords : cloneDefaults().captureKeywords
  };

  return {
    defaults,
    companies: stored.companies && typeof stored.companies === 'object' ? stored.companies : {}
  };
}

async function writeAllLeadConfigs(leadManagement) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    store.platform_settings = store.platform_settings || {};
    store.platform_settings.leadManagement = leadManagement;
    saveMemoryStore();
    return;
  }

  let existingJson = {};
  try {
    const rows = await executeQuery('SELECT settings_json FROM platform_settings WHERE id = 1 LIMIT 1');
    if (rows?.[0]?.settings_json) {
      existingJson = typeof rows[0].settings_json === 'string'
        ? JSON.parse(rows[0].settings_json)
        : rows[0].settings_json;
    }
  } catch (_) {}

  const nextJson = { ...existingJson, leadManagement };
  await executeQuery(
    `INSERT INTO platform_settings (id, settings_json) VALUES (1, ?)
     ON DUPLICATE KEY UPDATE settings_json = VALUES(settings_json)`,
    [JSON.stringify(nextJson)]
  );
}

function normalizeItems(items, defaultLockedItems = []) {
  const list = Array.isArray(items) ? items : [];
  const normalized = list
    .map((item, idx) => ({
      id: item.id || `item_${Date.now()}_${idx}`,
      key: item.key || undefined,
      name: String(item.name || '').trim(),
      color: item.color || undefined,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : idx,
      locked: Boolean(item.locked),
      hasCheck: Boolean(item.hasCheck)
    }))
    .filter((item) => item.name.length > 0);

  // Ensure locked system items cannot be deleted
  for (const lockedDef of defaultLockedItems) {
    if (!lockedDef.locked) continue;
    const exists = normalized.some((i) => i.key === lockedDef.key || i.id === lockedDef.id);
    if (!exists) {
      normalized.push({ ...lockedDef });
    }
  }

  return normalized.sort((a, b) => a.order - b.order);
}

export async function getLeadManagementConfig(businessId = null) {
  const all = await readAllLeadConfigs();
  const bizKey = businessId ? String(businessId) : '';
  const hasCompanyCopy = Boolean(bizKey && all.companies[bizKey]);
  const config = hasCompanyCopy ? all.companies[bizKey] : all.defaults;

  return {
    scope: bizKey ? 'company' : 'platform',
    businessId: bizKey ? Number(bizKey) : null,
    hasCompanyCopy,
    config: {
      statuses: [...(config.statuses || [])].sort((a, b) => a.order - b.order),
      sources: [...(config.sources || [])].sort((a, b) => a.order - b.order),
      captureKeywords: [...(config.captureKeywords || [])].sort((a, b) => a.order - b.order)
    }
  };
}

export async function saveLeadManagementConfig({ businessId = null, statuses, sources, captureKeywords }) {
  const all = await readAllLeadConfigs();
  const bizKey = businessId ? String(businessId) : '';
  const baseConfig = bizKey && all.companies[bizKey] ? all.companies[bizKey] : all.defaults;

  const nextConfig = {
    statuses: statuses !== undefined
      ? normalizeItems(statuses, DEFAULT_LEAD_MANAGEMENT.statuses)
      : baseConfig.statuses,
    sources: sources !== undefined
      ? normalizeItems(sources, DEFAULT_LEAD_MANAGEMENT.sources)
      : baseConfig.sources,
    captureKeywords: captureKeywords !== undefined
      ? normalizeItems(captureKeywords)
      : baseConfig.captureKeywords
  };

  if (bizKey) {
    all.companies[bizKey] = nextConfig;
  } else {
    all.defaults = nextConfig;
  }

  await writeAllLeadConfigs(all);
  return getLeadManagementConfig(businessId);
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findMatchingCaptureKeyword(messageText, captureKeywords = []) {
  const text = String(messageText || '').trim();
  if (!text) return null;

  for (const kwObj of captureKeywords) {
    const phrase = String(kwObj?.name || '').trim();
    if (!phrase) continue;
    // Whole-word, case-insensitive match
    const regex = new RegExp(`(?:^|\\b)${escapeRegex(phrase)}(?:$|\\b)`, 'i');
    if (regex.test(text)) {
      return phrase;
    }
  }
  return null;
}

export async function ensureLeadsTable() {
  await executeQuery(`
    CREATE TABLE IF NOT EXISTS leads (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      business_id BIGINT UNSIGNED NOT NULL,
      contact_id BIGINT UNSIGNED NULL,
      conversation_id BIGINT UNSIGNED NULL,
      whatsapp_account_id BIGINT UNSIGNED NULL,
      customer_name VARCHAR(255) NULL,
      customer_phone VARCHAR(64) NOT NULL,
      status VARCHAR(120) NOT NULL DEFAULT 'Grey Lead',
      source VARCHAR(120) NOT NULL DEFAULT 'WhatsApp',
      matched_keyword VARCHAR(160) NULL,
      last_message TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_lead_biz_phone (business_id, customer_phone),
      INDEX idx_leads_biz_status (business_id, status),
      INDEX idx_leads_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

/**
 * Automatically capture a customer as a Grey Lead when their inbound WhatsApp
 * message contains any configured Capture Keyword (whole words, any case).
 */
export async function captureLeadFromInboundMessage({
  businessId,
  accountId = null,
  conversationId = null,
  contact = null,
  messageText = ''
}) {
  if (!businessId || !messageText) return { captured: false };

  try {
    const all = await readAllLeadConfigs();
    const bizKey = String(businessId);

    // First time a company uses leads, initialize its own copy from platform defaults
    if (!all.companies[bizKey]) {
      all.companies[bizKey] = JSON.parse(JSON.stringify(all.defaults));
      await writeAllLeadConfigs(all).catch(() => {});
    }

    const activeConfig = all.companies[bizKey];
    const matchedKeyword = findMatchingCaptureKeyword(messageText, activeConfig.captureKeywords);
    if (!matchedKeyword) {
      return { captured: false };
    }

    const greyStatus =
      activeConfig.statuses.find((s) => s.key === 'grey_lead')?.name || 'Grey Lead';
    const whatsappSource =
      activeConfig.sources.find((s) => s.key === 'whatsapp')?.name || 'WhatsApp';

    const customerPhone = contact?.phone || '';
    const customerName =
      `${contact?.first_name || ''} ${contact?.last_name || ''}`.trim() ||
      contact?.name ||
      customerPhone ||
      'WhatsApp Customer';

    if (!customerPhone) return { captured: false };

    let leadRecord = null;
    const nowIso = new Date().toISOString();

    if (isUsingFallback()) {
      const store = getMemoryStore();
      if (!Array.isArray(store.leads)) store.leads = [];
      const existing = store.leads.find(
        (l) => Number(l.business_id) === Number(businessId) && l.customer_phone === customerPhone
      );

      if (existing) {
        existing.matched_keyword = matchedKeyword;
        existing.last_message = messageText;
        existing.updated_at = nowIso;
        leadRecord = existing;
      } else {
        const nextId = Math.max(0, ...store.leads.map((l) => Number(l.id) || 0)) + 1;
        leadRecord = {
          id: nextId,
          business_id: Number(businessId),
          contact_id: contact?.id || null,
          conversation_id: conversationId || null,
          whatsapp_account_id: accountId || null,
          customer_name: customerName,
          customer_phone: customerPhone,
          status: greyStatus,
          source: whatsappSource,
          matched_keyword: matchedKeyword,
          last_message: messageText,
          created_at: nowIso,
          updated_at: nowIso
        };
        store.leads.push(leadRecord);
      }

      if (contact) {
        if (!Array.isArray(contact.tags)) contact.tags = [];
        if (!contact.tags.includes(greyStatus)) contact.tags.push(greyStatus);
        const existingCf = typeof contact.custom_fields === 'string'
          ? (() => { try { return JSON.parse(contact.custom_fields); } catch (_) { return {}; } })()
          : (contact.custom_fields || {});
        contact.custom_fields = {
          ...existingCf,
          lead_status: greyStatus,
          source: whatsappSource,
          matched_keyword: matchedKeyword,
          last_message: messageText
        };
      }
      saveMemoryStore();
    } else {
      await ensureLeadsTable();
      await executeQuery(
        `INSERT INTO leads
          (business_id, contact_id, conversation_id, whatsapp_account_id, customer_name, customer_phone, status, source, matched_keyword, last_message, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE
           matched_keyword = VALUES(matched_keyword),
           last_message = VALUES(last_message),
           conversation_id = COALESCE(VALUES(conversation_id), conversation_id),
           updated_at = NOW()`,
        [
          businessId,
          contact?.id || null,
          conversationId || null,
          accountId || null,
          customerName,
          customerPhone,
          greyStatus,
          whatsappSource,
          matchedKeyword,
          messageText
        ]
      );

      const rows = await executeQuery(
        'SELECT * FROM leads WHERE business_id = ? AND customer_phone = ? LIMIT 1',
        [businessId, customerPhone]
      );
      leadRecord = rows?.[0] || null;

      if (contact?.id) {
        await executeQuery(
          `UPDATE contacts
           SET tags = JSON_ARRAY_APPEND(COALESCE(tags, '[]'), '$', ?),
               updated_at = NOW()
           WHERE id = ? AND (tags IS NULL OR NOT JSON_CONTAINS(COALESCE(tags, '[]'), JSON_QUOTE(?)))`,
          [greyStatus, contact.id, greyStatus]
        ).catch(() => {});

        await executeQuery(
          `UPDATE contacts
           SET custom_fields = JSON_SET(
                 COALESCE(NULLIF(custom_fields, ''), '{}'),
                 '$.lead_status', ?,
                 '$.source', ?,
                 '$.matched_keyword', ?,
                 '$.last_message', ?
               ),
               updated_at = NOW()
           WHERE id = ?`,
          [greyStatus, whatsappSource, matchedKeyword, messageText, contact.id]
        ).catch(() => {});
      }
    }

    // Notify company owner(s) via persistent Notifications + real-time socket
    try {
      let ownerIds = [];
      if (isUsingFallback()) {
        const store = getMemoryStore();
        ownerIds = (store.users || [])
          .filter((u) => Number(u.business_id) === Number(businessId) && u.role === 'owner')
          .map((u) => u.id);
      } else {
        const ownerRows = await executeQuery(
          `SELECT id FROM users WHERE business_id = ? AND role = 'owner' LIMIT 5`,
          [businessId]
        );
        ownerIds = (ownerRows || []).map((r) => r.id);
      }

      const notifTitle = 'New WhatsApp Lead Captured';
      const notifMsg = `${customerName} (${customerPhone}) replied with "${matchedKeyword}" and was added to Leads Manager as ${greyStatus}.`;

      if (ownerIds.length > 0) {
        for (const ownerId of ownerIds) {
          await createNotification({
            businessId: Number(businessId),
            userId: ownerId,
            title: notifTitle,
            message: notifMsg,
            type: 'success',
            link: '/leads'
          }).catch(() => {});
        }
      } else {
        await createNotification({
          businessId: Number(businessId),
          userId: null,
          title: notifTitle,
          message: notifMsg,
          type: 'success',
          link: '/leads'
        }).catch(() => {});
      }
    } catch (_) {}

    logger.info(
      `🎯 [LeadCapture] Captured "${customerName}" (${customerPhone}) as "${greyStatus}" via keyword "${matchedKeyword}" (biz: ${businessId})`
    );

    try {
      emitToTenant(businessId, 'lead:captured', { lead: leadRecord });
    } catch (_) {}

    return {
      captured: true,
      matchedKeyword,
      lead: leadRecord
    };
  } catch (err) {
    logger.error('[LeadCapture] Failed to capture lead from inbound message:', err.message);
    return { captured: false, error: err.message };
  }
}

export async function listCapturedLeads(businessId = null) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    const list = store.leads || [];
    return businessId
      ? list.filter((l) => Number(l.business_id) === Number(businessId)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      : [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  try {
    await ensureLeadsTable();
    if (businessId) {
      return await executeQuery(
        'SELECT * FROM leads WHERE business_id = ? ORDER BY updated_at DESC LIMIT 100',
        [businessId]
      );
    }
    return await executeQuery('SELECT * FROM leads ORDER BY updated_at DESC LIMIT 100');
  } catch (_) {
    return [];
  }
}

export default {
  DEFAULT_LEAD_MANAGEMENT,
  getLeadManagementConfig,
  saveLeadManagementConfig,
  findMatchingCaptureKeyword,
  captureLeadFromInboundMessage,
  listCapturedLeads
};
