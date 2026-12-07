import dns from 'dns/promises';
import net from 'net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  '169.254.169.254'
]);

/**
 * Check if an IPv4 or IPv6 address belongs to private, loopback, link-local, or reserved space
 */
export function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  const cleanIp = String(ip).replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (cleanIp.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(cleanIp.slice(7));
  }

  if (net.isIPv4(cleanIp)) {
    const parts = cleanIp.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (net.isIPv6(cleanIp)) {
    if (cleanIp === '::' || cleanIp === '::1') return true; // unspecified / loopback
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) return true; // ULA fc00::/7
    if (cleanIp.startsWith('fe8') || cleanIp.startsWith('fe9') || cleanIp.startsWith('fea') || cleanIp.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    return false;
  }

  return true;
}

/**
 * Validate an external URL against SSRF attacks before fetching
 * @param {string} rawUrl
 * @param {object} [options]
 * @param {boolean} [options.skipDnsLookup=false]
 * @returns {Promise<URL>}
 */
export async function assertSafeExternalUrl(rawUrl, { skipDnsLookup = false } = {}) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch (_) {
    const err = new Error('Invalid URL provided.');
    err.statusCode = 400;
    err.code = 'SSRF_INVALID_URL';
    throw err;
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    const err = new Error(`Disallowed URL protocol: ${parsed.protocol}`);
    err.statusCode = 400;
    err.code = 'SSRF_DISALLOWED_PROTOCOL';
    throw err;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    const err = new Error('Access to localhost or internal hostnames is blocked (SSRF protection).');
    err.statusCode = 403;
    err.code = 'SSRF_BLOCKED_HOST';
    throw err;
  }

  // Direct IP literal check
  const bareHost = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(bareHost)) {
    if (isPrivateOrReservedIp(bareHost)) {
      const err = new Error('Access to private or loopback IP ranges is blocked (SSRF protection).');
      err.statusCode = 403;
      err.code = 'SSRF_BLOCKED_IP';
      throw err;
    }
    return parsed;
  }

  if (!skipDnsLookup) {
    try {
      const records = await dns.lookup(hostname, { all: true });
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          const err = new Error('Target domain resolves to a private or loopback IP address (SSRF protection).');
          err.statusCode = 403;
          err.code = 'SSRF_DNS_PRIVATE_IP';
          throw err;
        }
      }
    } catch (dnsErr) {
      if (dnsErr.code && String(dnsErr.code).startsWith('SSRF_')) {
        throw dnsErr;
      }
      const err = new Error('Unable to resolve external hostname safely.');
      err.statusCode = 400;
      err.code = 'SSRF_DNS_FAILED';
      throw err;
    }
  }

  return parsed;
}
