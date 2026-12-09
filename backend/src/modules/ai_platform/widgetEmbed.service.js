import crypto from 'crypto';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';

function parseDomains(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function extractHostnameFromHeaders(originHeader, refererHeader, explicitHost = null) {
  const candidate = explicitHost || originHeader || refererHeader || '';
  if (!candidate) return null;
  try {
    const u = new URL(String(candidate).includes('://') ? String(candidate) : `https://${candidate}`);
    return u.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export async function getGlobalMaxEmbedSites() {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    return Number(store.ai_platform_settings?.max_embed_sites || 1);
  }
  try {
    const rows = await executeQuery('SELECT max_embed_sites FROM ai_platform_settings WHERE id = 1 LIMIT 1');
    return Number(rows?.[0]?.max_embed_sites || 1);
  } catch {
    return 1;
  }
}

export async function getEffectiveMaxEmbedSites(tenantId) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    const biz = (store.businesses || []).find((b) => Number(b.id) === Number(tenantId));
    if (biz && biz.max_embed_sites !== undefined && biz.max_embed_sites !== null) {
      return Number(biz.max_embed_sites);
    }
    return getGlobalMaxEmbedSites();
  }
  try {
    const rows = await executeQuery('SELECT max_embed_sites FROM businesses WHERE id = ? LIMIT 1', [Number(tenantId)]);
    const val = rows?.[0]?.max_embed_sites;
    if (val !== undefined && val !== null) return Number(val);
  } catch (_) {}
  return getGlobalMaxEmbedSites();
}

export async function setSuperAdminEmbedLimits({ globalMaxEmbedSites, tenantId = null, tenantMaxEmbedSites = null, updatedBy = null }) {
  if (globalMaxEmbedSites !== undefined && globalMaxEmbedSites !== null) {
    const limit = Math.max(1, Math.min(1000, Number(globalMaxEmbedSites)));
    if (isUsingFallback()) {
      const store = getMemoryStore();
      if (!store.ai_platform_settings) store.ai_platform_settings = {};
      store.ai_platform_settings.max_embed_sites = limit;
      saveMemoryStore();
    } else {
      await executeQuery(
        `INSERT INTO ai_platform_settings (id, max_embed_sites, updated_by)
         VALUES (1, ?, ?)
         ON DUPLICATE KEY UPDATE max_embed_sites = VALUES(max_embed_sites), updated_by = VALUES(updated_by)`,
        [limit, updatedBy]
      );
    }
  }

  if (tenantId) {
    const val = tenantMaxEmbedSites === null || tenantMaxEmbedSites === '' ? null : Math.max(1, Math.min(1000, Number(tenantMaxEmbedSites)));
    if (isUsingFallback()) {
      const store = getMemoryStore();
      const biz = (store.businesses || []).find((b) => Number(b.id) === Number(tenantId));
      if (biz) {
        biz.max_embed_sites = val;
        saveMemoryStore();
      }
    } else {
      await executeQuery('UPDATE businesses SET max_embed_sites = ? WHERE id = ?', [val, Number(tenantId)]);
    }
  }

  return getSuperAdminEmbedLimitsSummary();
}

export async function getSuperAdminEmbedLimitsSummary() {
  const globalMaxEmbedSites = await getGlobalMaxEmbedSites();
  let companies = [];
  if (isUsingFallback()) {
    const store = getMemoryStore();
    companies = (store.businesses || []).map((b) => ({
      id: b.id,
      name: b.name,
      maxEmbedSites: b.max_embed_sites ?? null
    }));
  } else {
    try {
      const rows = await executeQuery('SELECT id, name, max_embed_sites FROM businesses ORDER BY id ASC LIMIT 200');
      companies = (rows || []).map((b) => ({
        id: b.id,
        name: b.name,
        maxEmbedSites: b.max_embed_sites ?? null
      }));
    } catch (_) {}
  }
  return { globalMaxEmbedSites, companies };
}

export async function ensureAgentEmbedConfig({ tenantId, agentId, publicApiBase = '' }) {
  let agent = null;
  if (isUsingFallback()) {
    const store = getMemoryStore();
    agent = (store.ai_agents || []).find(
      (a) => Number(a.id) === Number(agentId) && Number(a.business_id) === Number(tenantId)
    );
    if (!agent) {
      const err = new Error('AI Agent not found.');
      err.statusCode = 404;
      throw err;
    }
    if (!agent.embed_token) {
      agent.embed_token = `emb_${crypto.randomBytes(12).toString('hex')}`;
      saveMemoryStore();
    }
  } else {
    const rows = await executeQuery(
      'SELECT id, business_id, name, embed_token, embed_domains_json FROM ai_agents WHERE id = ? AND business_id = ? LIMIT 1',
      [Number(agentId), Number(tenantId)]
    );
    if (!rows || rows.length === 0) {
      const err = new Error('AI Agent not found.');
      err.statusCode = 404;
      throw err;
    }
    agent = rows[0];
    if (!agent.embed_token) {
      agent.embed_token = `emb_${crypto.randomBytes(12).toString('hex')}`;
      await executeQuery('UPDATE ai_agents SET embed_token = ? WHERE id = ? AND business_id = ?', [
        agent.embed_token,
        Number(agentId),
        Number(tenantId)
      ]);
    }
  }

  const usedDomains = parseDomains(agent.embed_domains_json || agent.embed_domains);
  const maxEmbedSites = await getEffectiveMaxEmbedSites(tenantId);
  const base = publicApiBase.replace(/\/+$/, '');
  const scriptUrl = `${base}/api/ai-gateway/widget/${agent.embed_token}.js`;
  const scriptSnippet = `<script src="${scriptUrl}" async></script>`;

  return {
    agentId: Number(agent.id),
    embedToken: agent.embed_token,
    scriptUrl,
    scriptSnippet,
    maxEmbedSites,
    usedDomains,
    usedCount: usedDomains.length,
    remainingSlots: Math.max(0, maxEmbedSites - usedDomains.length)
  };
}

export async function removeEmbedDomain({ tenantId, agentId, domain }) {
  const cleanDomain = String(domain || '').trim().toLowerCase();
  if (!cleanDomain) {
    const err = new Error('Domain is required.');
    err.statusCode = 400;
    throw err;
  }

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const agent = (store.ai_agents || []).find(
      (a) => Number(a.id) === Number(agentId) && Number(a.business_id) === Number(tenantId)
    );
    if (!agent) {
      const err = new Error('AI Agent not found.');
      err.statusCode = 404;
      throw err;
    }
    const nextDomains = parseDomains(agent.embed_domains_json || agent.embed_domains).filter((d) => d !== cleanDomain);
    agent.embed_domains_json = JSON.stringify(nextDomains);
    agent.embed_domains = nextDomains;
    saveMemoryStore();
  } else {
    const rows = await executeQuery(
      'SELECT embed_domains_json FROM ai_agents WHERE id = ? AND business_id = ? LIMIT 1',
      [Number(agentId), Number(tenantId)]
    );
    if (!rows || rows.length === 0) {
      const err = new Error('AI Agent not found.');
      err.statusCode = 404;
      throw err;
    }
    const nextDomains = parseDomains(rows[0].embed_domains_json).filter((d) => d !== cleanDomain);
    await executeQuery('UPDATE ai_agents SET embed_domains_json = ? WHERE id = ? AND business_id = ?', [
      JSON.stringify(nextDomains),
      Number(agentId),
      Number(tenantId)
    ]);
  }

  return ensureAgentEmbedConfig({ tenantId, agentId });
}

export async function resolveAgentByEmbedToken(embedToken) {
  if (!embedToken) return null;
  if (isUsingFallback()) {
    const store = getMemoryStore();
    return (store.ai_agents || []).find((a) => a.embed_token === embedToken) || null;
  }
  const rows = await executeQuery(
    'SELECT id, business_id, name, status, embed_token, embed_domains_json FROM ai_agents WHERE embed_token = ? LIMIT 1',
    [String(embedToken)]
  );
  return rows?.[0] || null;
}

/**
 * Validate whether the caller website domain is allowed within Super Admin's max_embed_sites quota
 */
export async function validateAndTrackEmbedDomain({ agent, originHeader, refererHeader, explicitHost = null }) {
  const hostname = extractHostnameFromHeaders(originHeader, refererHeader, explicitHost);
  if (!hostname) {
    return { allowed: true, hostname: 'direct', domains: parseDomains(agent.embed_domains_json || agent.embed_domains) };
  }

  const maxSites = await getEffectiveMaxEmbedSites(agent.business_id);
  const currentDomains = parseDomains(agent.embed_domains_json || agent.embed_domains);

  if (currentDomains.includes(hostname)) {
    return { allowed: true, hostname, domains: currentDomains, maxSites };
  }

  if (currentDomains.length >= maxSites) {
    const err = new Error(
      `Website embed limit reached (${currentDomains.length}/${maxSites} sites used). Contact Super Admin to increase your site limit.`
    );
    err.statusCode = 403;
    err.code = 'EMBED_SITE_LIMIT_REACHED';
    throw err;
  }

  const updatedDomains = [...currentDomains, hostname];
  if (isUsingFallback()) {
    agent.embed_domains_json = JSON.stringify(updatedDomains);
    agent.embed_domains = updatedDomains;
    saveMemoryStore();
  } else {
    await executeQuery('UPDATE ai_agents SET embed_domains_json = ? WHERE id = ? AND business_id = ?', [
      JSON.stringify(updatedDomains),
      Number(agent.id),
      Number(agent.business_id)
    ]);
  }

  return { allowed: true, hostname, domains: updatedDomains, maxSites };
}

export function buildWidgetScript({ embedToken, apiBaseUrl, agentName = 'AI Assistant' }) {
  const safeBase = String(apiBaseUrl || '').replace(/\/+$/, '');
  const safeName = JSON.stringify(String(agentName || 'AI Assistant'));
  const safeEndpoint = JSON.stringify(`${safeBase}/api/ai-gateway/widget/${encodeURIComponent(embedToken)}/chat`);

  return `(function(){
  if (window.__workiansAiWidgetLoaded) return;
  window.__workiansAiWidgetLoaded = true;
  var AGENT_NAME = ${safeName};
  var CHAT_URL = ${safeEndpoint};

  var btn = document.createElement('button');
  btn.innerHTML = '💬 Chat';
  btn.style.cssText = 'position:fixed;bottom:22px;right:22px;z-index:999999;background:#0c4a3e;color:#fff;border:none;border-radius:999px;padding:12px 18px;font-family:system-ui,sans-serif;font-weight:600;font-size:14px;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,0.2);';

  var box = document.createElement('div');
  box.style.cssText = 'display:none;position:fixed;bottom:78px;right:22px;width:340px;max-width:92vw;height:450px;z-index:999999;background:#fff;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,0.22);overflow:hidden;font-family:system-ui,sans-serif;flex-direction:column;border:1px solid #e2e8e6;';

  box.innerHTML = '<div style="background:#0c4a3e;color:#fff;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:14px;"><span>' + AGENT_NAME + '</span><span id="wk-close" style="cursor:pointer;font-size:18px;">&times;</span></div>' +
    '<div id="wk-msgs" style="flex:1;padding:12px;overflow-y:auto;background:#efeae2;display:flex;flex-direction:column;gap:8px;font-size:13px;">' +
      '<div style="background:#fff;padding:8px 11px;border-radius:10px;align-self:flex-start;max-width:85%;">Hi! How can I help you today?</div>' +
    '</div>' +
    '<form id="wk-form" style="display:flex;padding:8px;gap:6px;border-top:1px solid #e5e7eb;background:#fff;">' +
      '<input id="wk-in" type="text" placeholder="Type your message..." style="flex:1;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;outline:none;" />' +
      '<button type="submit" style="background:#0c4a3e;color:#fff;border:none;border-radius:8px;padding:0 14px;font-weight:600;cursor:pointer;">Send</button>' +
    '</form>';

  document.body.appendChild(btn);
  document.body.appendChild(box);

  btn.onclick = function(){ box.style.display = box.style.display === 'none' ? 'flex' : 'none'; };
  box.querySelector('#wk-close').onclick = function(){ box.style.display = 'none'; };

  var msgs = box.querySelector('#wk-msgs');
  var form = box.querySelector('#wk-form');
  var input = box.querySelector('#wk-in');

  function addBubble(text, isUser){
    var d = document.createElement('div');
    d.textContent = text;
    d.style.cssText = isUser
      ? 'background:#0c4a3e;color:#fff;padding:8px 11px;border-radius:10px;align-self:flex-end;max-width:85%;white-space:pre-wrap;'
      : 'background:#fff;color:#111827;padding:8px 11px;border-radius:10px;align-self:flex-start;max-width:85%;white-space:pre-wrap;box-shadow:0 1px 2px rgba(0,0,0,0.08);';
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  }

  form.onsubmit = function(e){
    e.preventDefault();
    var q = (input.value || '').trim();
    if (!q) return;
    input.value = '';
    addBubble(q, true);
    fetch(CHAT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: q })
    })
    .then(function(r){ return r.json(); })
    .then(function(data){
      if (data && data.reply) addBubble(data.reply, false);
      else addBubble((data && data.error && data.error.message) || 'Sorry, unavailable right now.', false);
    })
    .catch(function(){ addBubble('Connection error. Please try again.', false); });
  };
})();`;
}
