import IORedis from 'ioredis';

let redisClient = null;
let redisAvailable = false;
const memoryWindows = new Map();

export function getRedisClient() {
  if (redisClient) return redisAvailable ? redisClient : null;
  if (process.env.REDIS_DISABLED === 'true' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    redisClient = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: () => null
    });
    redisClient.on('ready', () => { redisAvailable = true; });
    redisClient.on('error', () => { redisAvailable = false; });
    redisClient.connect().catch(() => { redisAvailable = false; });
  } catch (_) {
    redisAvailable = false;
  }
  return redisAvailable ? redisClient : null;
}

/**
 * Tenant-level & Agent-level sliding-window rate limiter
 */
export async function checkRateLimit({ tenantId, agentId = 'global', maxPerMinute = 60 }) {
  const key = `ai_rl:${tenantId}:${agentId}`;
  const now = Date.now();
  const windowMs = 60_000;
  const client = getRedisClient();

  if (client) {
    try {
      const count = await client.incr(key);
      if (count === 1) {
        await client.pexpire(key, windowMs);
      }
      return {
        allowed: count <= maxPerMinute,
        remaining: Math.max(0, maxPerMinute - count),
        limit: maxPerMinute,
        backend: 'redis'
      };
    } catch (_) {
      // Fall back to memory window if Redis fails mid-request
    }
  }

  const timestamps = (memoryWindows.get(key) || []).filter((ts) => ts > now - windowMs);
  if (timestamps.length >= maxPerMinute) {
    memoryWindows.set(key, timestamps);
    return { allowed: false, remaining: 0, limit: maxPerMinute, backend: 'memory' };
  }
  timestamps.push(now);
  memoryWindows.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, maxPerMinute - timestamps.length),
    limit: maxPerMinute,
    backend: 'memory'
  };
}

export function aiTenantRateLimitMiddleware(maxPerMinute = 60) {
  return async (req, res, next) => {
    const tenantId = req.businessId || 'anon';
    const agentId = req.params?.agentId || req.body?.agentId || 'gateway';
    const result = await checkRateLimit({ tenantId, agentId, maxPerMinute });
    res.setHeader('X-RateLimit-Limit', String(result.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      return res.status(429).json({
        success: false,
        requestId: req.requestId,
        error: {
          code: 'TENANT_RATE_LIMIT_EXCEEDED',
          message: 'Tenant AI rate limit exceeded. Please retry after a short pause.'
        }
      });
    }
    next();
  };
}
