import { v4 as uuidv4 } from 'uuid';
import logger from '../../utils/logger.js';
import { redactSecrets } from '../../utils/crypto.js';

/**
 * Layer 1 Middleware: Assigns a unique requestId to every AI Gateway request
 */
export function attachRequestContext(req, res, next) {
  const incomingId = req.headers['x-request-id'];
  const requestId = (typeof incomingId === 'string' && incomingId.trim().length > 0 && incomingId.length <= 64)
    ? incomingId.trim()
    : `req_${uuidv4()}`;

  req.requestId = requestId;
  req.requestStartMs = Date.now();
  res.setHeader('x-request-id', requestId);
  next();
}

/**
 * Structured JSON logger with automatic secret redaction
 */
export function logStructured(level, event, payload = {}) {
  const safePayload = redactSecrets({
    ts: new Date().toISOString(),
    level,
    event,
    ...payload
  });
  if (level === 'error') {
    logger.error(JSON.stringify(safePayload));
  } else if (level === 'warn') {
    logger.warn(JSON.stringify(safePayload));
  } else {
    logger.info(JSON.stringify(safePayload));
  }
}

/**
 * Structured error formatter for AI Gateway responses
 */
export function aiGatewayErrorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const code = err.code || (status === 403 ? 'FORBIDDEN' : status === 401 ? 'UNAUTHORIZED' : status === 429 ? 'RATE_LIMITED' : 'AI_GATEWAY_ERROR');
  const safeMessage = status >= 500 ? 'Internal AI Gateway error' : (err.message || 'Request failed');

  logStructured(status >= 500 ? 'error' : 'warn', 'ai_gateway_error', {
    requestId: req.requestId,
    tenantId: req.businessId || null,
    userId: req.user?.id || null,
    status,
    code,
    message: err.message
  });

  res.status(status).json({
    success: false,
    requestId: req.requestId,
    error: {
      code,
      message: safeMessage,
      ...(err.details ? { details: err.details } : {})
    }
  });
}
