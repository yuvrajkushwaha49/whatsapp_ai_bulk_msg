import crypto from 'crypto';
import logger from '../../utils/logger.js';

/**
 * Normalize Indian/international phone for Exotel (digits or +E.164)
 */
export function normalizeCallPhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (raw.startsWith('+')) return `+${digits}`;
  return digits ? `+${digits}` : '';
}

/**
 * Initiate an Outbound Call via Exotel Calls API
 */
export async function initiateExotelCall({
  config,
  toNumber,
  callerId = null,
  appId = null,
  customField = '',
  statusCallbackUrl = ''
}) {
  const sid = config?.exotelAccountSid;
  const apiKey = config?.exotelApiKey;
  const apiToken = config?.exotelApiToken;
  const subdomain = config?.exotelSubdomain || 'api.exotel.com';
  const virtualNumber = callerId || config?.exotelCallerId;
  const flowAppId = appId || config?.exotelAppId;

  if (!sid || !apiKey || !apiToken || !virtualNumber) {
    const err = new Error('Exotel credentials (Account SID, API Key, API Token, and Caller ID) must be configured in AI Calling Settings.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedTo = normalizeCallPhone(toNumber);
  if (!normalizedTo) {
    const err = new Error('Valid destination phone number is required.');
    err.statusCode = 400;
    throw err;
  }

  const endpoint = `https://${encodeURIComponent(apiKey)}:${encodeURIComponent(apiToken)}@${subdomain}/v1/Accounts/${encodeURIComponent(sid)}/Calls/connect.json`;
  const form = new URLSearchParams();
  form.set('From', normalizedTo);
  form.set('CallerId', virtualNumber);
  if (flowAppId) {
    form.set('Url', `http://my.exotel.com/${sid}/exoml/start_voice/${flowAppId}`);
  }
  if (customField) {
    form.set('CustomField', String(customField).slice(0, 250));
  }
  if (statusCallbackUrl) {
    form.set('StatusCallback', statusCallbackUrl);
    form.set('StatusCallbackEvents[0]', 'terminal');
    form.set('StatusCallbackEvents[1]', 'answered');
  }
  form.set('Record', 'true');

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(15000)
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = data?.RestException?.Message || data?.message || `Exotel API error (${resp.status})`;
    logger.warn(`[Exotel] Outbound call failed: ${msg}`);
    const err = new Error(msg);
    err.statusCode = resp.status >= 400 && resp.status < 500 ? 400 : 502;
    throw err;
  }

  const callObj = data?.Call || {};
  return {
    exotelCallSid: callObj.Sid || null,
    status: String(callObj.Status || 'initiated').toLowerCase(),
    raw: callObj
  };
}

/**
 * Terminate an active Exotel call via REST API
 */
export async function hangupExotelCall({ config, exotelCallSid }) {
  if (!config?.exotelAccountSid || !config?.exotelApiKey || !config?.exotelApiToken || !exotelCallSid) {
    return { ok: false, skipped: true };
  }
  const subdomain = config.exotelSubdomain || 'api.exotel.com';
  const endpoint = `https://${encodeURIComponent(config.exotelApiKey)}:${encodeURIComponent(config.exotelApiToken)}@${subdomain}/v1/Accounts/${encodeURIComponent(config.exotelAccountSid)}/Calls/${encodeURIComponent(exotelCallSid)}.json`;
  const form = new URLSearchParams();
  form.set('Status', 'completed');

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(10000)
  });
  return { ok: resp.ok };
}

/**
 * Verify Exotel webhook token / HMAC signature when configured
 */
export function verifyExotelWebhookAuth(req, webhookSecret) {
  if (!webhookSecret) return true;
  const headerSig = req.headers['x-exotel-signature'] || req.headers['x-webhook-secret'] || req.query?.token || '';
  if (!headerSig) return false;
  if (headerSig === webhookSecret) return true;

  try {
    const raw = req.rawBody || JSON.stringify(req.body || {});
    const expected = crypto.createHmac('sha256', webhookSecret).update(raw).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(String(headerSig)), Buffer.from(expected));
  } catch {
    return false;
  }
}
