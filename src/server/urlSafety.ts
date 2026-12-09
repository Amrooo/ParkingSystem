import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';

const MAX_REMOTE_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB cap
const DEFAULT_TIMEOUT_MS = 10_000;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  if (lower.startsWith('::ffff:')) {
    const v4 = lower.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIpv4(v4);
  }
  return false;
}

export function isPrivateIpAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateOrReservedIpv4(ip);
  if (net.isIPv6(ip)) return isPrivateOrReservedIpv6(ip);
  return true;
}

export async function assertSafeRemoteHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid remote URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are allowed for remote media');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not permitted');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Internal hostnames are blocked');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIpAddress(hostname)) {
      throw new Error('Private or loopback IP addresses are blocked');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) {
    throw new Error('Unable to resolve remote hostname');
  }
  for (const rec of records) {
    if (isPrivateIpAddress(rec.address)) {
      throw new Error('Hostname resolves to a private or reserved IP address');
    }
  }
  return parsed;
}

export async function safeFetchRemoteImage(
  rawUrl: string,
  expectedSha256?: string
): Promise<{ buffer: Buffer; contentType: string; sha256: string }> {
  const safeUrl = await assertSafeRemoteHttpsUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const resp = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Remote image returned HTTP ${resp.status}`);
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new Error('Remote resource is not an image');
    }

    const contentLen = Number(resp.headers.get('content-length') || 0);
    if (contentLen > MAX_REMOTE_IMAGE_BYTES) {
      throw new Error('Remote image exceeds 10 MB size limit');
    }

    const arr = new Uint8Array(await resp.arrayBuffer());
    if (arr.byteLength === 0 || arr.byteLength > MAX_REMOTE_IMAGE_BYTES) {
      throw new Error('Remote image payload is empty or exceeds 10 MB limit');
    }

    const buffer = Buffer.from(arr);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    if (expectedSha256 && expectedSha256.trim().length > 0) {
      const cleanExpected = expectedSha256.trim().toLowerCase();
      if (sha256 !== cleanExpected) {
        throw new Error('Image SHA-256 checksum mismatch');
      }
    }

    return { buffer, contentType: contentType.split(';')[0].trim(), sha256 };
  } finally {
    clearTimeout(timer);
  }
}
