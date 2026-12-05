import * as webhooksService from './webhooks.service.js';
import { verifyMetaSignature } from '../whatsapp/metaClient.js';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import logger from '../../utils/logger.js';

const webhookTelemetry = {
  status: null,
  lastReceivedAt: null,
  lastEventType: null,
  lastHttpStatus: null,
  lastError: null
};

export function getWebhookTelemetry() {
  return { ...webhookTelemetry };
}

export function recordWebhookAttempt({ status, httpStatus, eventType, error = null, payload = null }) {
  const nowIso = new Date().toISOString();
  webhookTelemetry.status = status;
  webhookTelemetry.lastReceivedAt = nowIso;
  webhookTelemetry.lastEventType = eventType || 'whatsapp_business_account';
  webhookTelemetry.lastHttpStatus = httpStatus;
  webhookTelemetry.lastError = error || null;

  // Best-effort persistence to webhook_events so status survives server restarts
  const eventId = `wh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (isUsingFallback()) {
    try {
      const store = getMemoryStore();
      store.webhook_events = store.webhook_events || [];
      store.webhook_events.push({
        id: store.webhook_events.length + 1,
        event_id: eventId,
        event_type: webhookTelemetry.lastEventType,
        raw_payload: payload || {},
        processed: !error,
        processed_at: nowIso,
        error: error || null,
        created_at: nowIso
      });
      if (store.webhook_events.length > 200) {
        store.webhook_events = store.webhook_events.slice(-200);
      }
      saveMemoryStore();
    } catch (_) {}
  } else {
    executeQuery(
      `INSERT INTO webhook_events (event_id, event_type, raw_payload, processed, processed_at, error)
       VALUES (?, ?, ?, ?, NOW(), ?)`,
      [eventId, webhookTelemetry.lastEventType, JSON.stringify(payload || {}), !error, error || null]
    ).catch(() => {});
  }
}

export function getVerification(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const verifiedChallenge = webhooksService.verifyChallenge(mode, token, challenge);
  if (verifiedChallenge) {
    return res.status(200).send(verifiedChallenge);
  }

  logger.warn('[Webhook] Verification failed with invalid token');
  return res.sendStatus(403);
}

export async function handleWebhookEvent(req, res, next) {
  try {
    const eventType =
      req.body?.object ||
      req.body?.entry?.[0]?.changes?.[0]?.field ||
      'whatsapp_business_account';

    // 1. Signature validation (HMAC SHA-256)
    const signature = req.headers['x-hub-signature-256'];
    const rawBody = req.rawBody || JSON.stringify(req.body);

    if (!signature) {
      try {
        const { getSecurityPolicy } = await import('../admin/security.service.js');
        const policy = await getSecurityPolicy();
        if (policy.requireWebhookSignature) {
          logger.error('[Webhook] Rejected unsigned webhook payload (Strict Signature Policy enabled)');
          recordWebhookAttempt({
            status: 'failed',
            httpStatus: 401,
            eventType,
            error: 'Missing x-hub-signature-256 header',
            payload: req.body
          });
          return res.status(401).json({ success: false, error: 'Missing x-hub-signature-256 signature' });
        }
      } catch (_) {}
    }

    if (signature) {
      let isValid = verifyMetaSignature(rawBody, signature);
      if (!isValid) {
        try {
          const { decryptToken } = await import('../../utils/crypto.js');
          const configs = await executeQuery('SELECT encrypted_meta_app_secret FROM platform_meta_configs LIMIT 1');
          if (configs && configs[0]?.encrypted_meta_app_secret) {
            const dbSecret = decryptToken(configs[0].encrypted_meta_app_secret);
            if (dbSecret) {
              isValid = verifyMetaSignature(rawBody, signature, dbSecret);
            }
          }
        } catch (_) {}
      }

      if (!isValid) {
        logger.error('[Webhook] Meta signature verification failed');
        recordWebhookAttempt({
          status: 'failed',
          httpStatus: 401,
          eventType,
          error: 'Invalid HMAC signature',
          payload: req.body
        });
        return res.status(401).json({ success: false, error: 'Invalid HMAC signature' });
      }
    }

    // 2. Acknowledge Meta immediately with 200
    recordWebhookAttempt({
      status: 'success',
      httpStatus: 200,
      eventType,
      error: null,
      payload: req.body
    });
    res.status(200).json({ status: 'EVENT_RECEIVED' });

    // 3. Process payload asynchronously
    setImmediate(async () => {
      try {
        await webhooksService.processWebhookPayload(req.body);
      } catch (err) {
        logger.error('[Webhook] Async processing error', err);
        recordWebhookAttempt({
          status: 'failed',
          httpStatus: 500,
          eventType,
          error: err?.message || 'Webhook processing error',
          payload: req.body
        });
      }
    });
  } catch (error) {
    next(error);
  }
}

export default {
  getVerification,
  handleWebhookEvent,
  getWebhookTelemetry,
  recordWebhookAttempt
};
