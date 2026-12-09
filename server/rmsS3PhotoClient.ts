import crypto from 'crypto';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';

const DEFAULT_S3_ENDPOINT = 'https://s3.ru-6.storage.selcloud.ru';
const DEFAULT_S3_REGION = 'ru-6';
const DEFAULT_S3_BUCKET = 'pms-rms-photos';
const MAX_S3_PHOTO_BYTES = 12 * 1024 * 1024;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ITEMS = 48;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface CachedPhoto {
  buffer: Buffer;
  contentType: string;
  sha256: string;
  etag?: string;
  expiresAt: number;
}

const photoCache = new Map<string, CachedPhoto>();
let cachedClient: S3Client | null = null;
let cachedClientKey = '';

function getS3EnvConfig() {
  const endpoint = (process.env.RMS_S3_ENDPOINT || DEFAULT_S3_ENDPOINT).trim().replace(/\/+$/, '');
  const region = (process.env.RMS_S3_REGION || DEFAULT_S3_REGION).trim();
  const bucket = (process.env.RMS_S3_BUCKET || DEFAULT_S3_BUCKET).trim();
  const accessKeyId = (
    process.env.RMS_S3_ACCESS_KEY_ID ||
    process.env.AWS_ACCESS_KEY_ID ||
    ''
  ).trim();
  const secretAccessKey = (
    process.env.RMS_S3_SECRET_ACCESS_KEY ||
    process.env.AWS_SECRET_ACCESS_KEY ||
    ''
  ).trim();

  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    configured: Boolean(accessKeyId && secretAccessKey && endpoint && bucket),
  };
}

export function getRmsS3ConfigStatus() {
  const cfg = getS3EnvConfig();
  return {
    configured: cfg.configured,
    endpoint: cfg.endpoint,
    region: cfg.region,
    bucket: cfg.bucket,
    forcePathStyle: true,
  };
}

export function validateSafeS3ObjectKey(rawKey: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(rawKey).trim();
    } catch {
      return rawKey.trim();
    }
  })();

  if (!decoded || decoded.length > 512) {
    throw Object.assign(new Error('Invalid S3 object key length'), { statusCode: 400 });
  }
  if (
    decoded.startsWith('/') ||
    decoded.includes('..') ||
    decoded.includes('\\') ||
    decoded.includes('\0') ||
    /[\r\n]/.test(decoded)
  ) {
    throw Object.assign(new Error('Invalid S3 object key path'), { statusCode: 400 });
  }
  if (!/^[A-Za-z0-9._/@:+-]+$/.test(decoded)) {
    throw Object.assign(new Error('Unsupported characters in S3 object key'), { statusCode: 400 });
  }
  return decoded;
}

export function extractRmsS3ObjectKey(urlOrProxyPath?: string | null): string | null {
  if (!urlOrProxyPath || typeof urlOrProxyPath !== 'string') return null;
  const trimmed = urlOrProxyPath.trim();
  if (!trimmed) return null;

  // 1. Already rewritten backend proxy path: /api/rms/s3-photo?key=...
  if (trimmed.startsWith('/api/rms/s3-photo')) {
    try {
      const parsed = new URL(trimmed, 'https://local.invalid');
      const key = parsed.searchParams.get('key');
      if (!key) return null;
      return validateSafeS3ObjectKey(key);
    } catch {
      return null;
    }
  }

  // 2. Direct path-style S3 API link: https://s3.ru-6.storage.selcloud.ru/pms-rms-photos/<objectKey>
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const cfg = getS3EnvConfig();
      const endpointUrl = new URL(cfg.endpoint);
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() !== endpointUrl.hostname.toLowerCase()) {
        return null;
      }
      const bucketPrefix = `/${cfg.bucket}/`;
      if (!parsed.pathname.startsWith(bucketPrefix)) {
        return null;
      }
      const rawKey = parsed.pathname.slice(bucketPrefix.length);
      return validateSafeS3ObjectKey(rawKey);
    } catch {
      return null;
    }
  }

  return null;
}

export function toBrowserSafeRmsPhotoUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  const s3Key = extractRmsS3ObjectKey(trimmed);
  if (s3Key) {
    return `/api/rms/s3-photo?key=${encodeURIComponent(s3Key)}`;
  }
  return trimmed;
}

function getS3Client(): { client: S3Client; bucket: string } {
  const cfg = getS3EnvConfig();
  if (!cfg.configured) {
    throw Object.assign(
      new Error(
        'RMS private S3 credentials are not configured on the server. Set RMS_S3_ACCESS_KEY_ID and RMS_S3_SECRET_ACCESS_KEY in Settings -> Secrets.'
      ),
      { statusCode: 503 }
    );
  }
  const keySig = `${cfg.endpoint}|${cfg.region}|${cfg.bucket}|${cfg.accessKeyId.slice(0, 6)}|${cfg.secretAccessKey.length}`;
  if (!cachedClient || cachedClientKey !== keySig) {
    cachedClient = new S3Client({
      endpoint: cfg.endpoint,
      region: cfg.region,
      forcePathStyle: true,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedClientKey = keySig;
  }
  return { client: cachedClient, bucket: cfg.bucket };
}

function detectImageMimeFromBuffer(buf: Buffer, headerMime?: string): string {
  const normalizedHeader = (headerMime || '').split(';')[0].trim().toLowerCase();
  if (normalizedHeader === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_IMAGE_MIMES.has(normalizedHeader)) return normalizedHeader;

  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return '';
}

export async function fetchRmsS3Photo(rawObjectKey: string): Promise<{
  buffer: Buffer;
  contentType: string;
  sha256: string;
  etag?: string;
  cached: boolean;
}> {
  const objectKey = validateSafeS3ObjectKey(rawObjectKey);

  const existing = photoCache.get(objectKey);
  if (existing && existing.expiresAt > Date.now()) {
    return {
      buffer: existing.buffer,
      contentType: existing.contentType,
      sha256: existing.sha256,
      etag: existing.etag,
      cached: true,
    };
  }

  const { client, bucket } = getS3Client();
  let resp;
  try {
    resp = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: objectKey,
      })
    );
  } catch (err: any) {
    const code = err?.name || err?.Code || '';
    const httpStatus = err?.$metadata?.httpStatusCode;
    if (code === 'NoSuchKey' || httpStatus === 404) {
      throw Object.assign(new Error(`Private S3 photo not found: ${objectKey}`), {
        statusCode: 404,
      });
    }
    if (code === 'AccessDenied' || code === 'InvalidAccessKeyId' || code === 'SignatureDoesNotMatch' || httpStatus === 403) {
      throw Object.assign(new Error(`S3 access denied for photo: ${objectKey}`), {
        statusCode: 502,
      });
    }
    throw Object.assign(
      new Error(`Failed to fetch private S3 photo (${code || 'S3Error'})`),
      { statusCode: 502 }
    );
  }

  if (!resp.Body) {
    throw Object.assign(new Error('S3 returned an empty photo body'), { statusCode: 502 });
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of resp.Body as AsyncIterable<Uint8Array>) {
    const bufChunk = Buffer.from(chunk);
    totalBytes += bufChunk.length;
    if (totalBytes > MAX_S3_PHOTO_BYTES) {
      throw Object.assign(new Error('S3 photo exceeds maximum 12 MB size limit'), {
        statusCode: 413,
      });
    }
    chunks.push(bufChunk);
  }

  const buffer = Buffer.concat(chunks, totalBytes);
  const contentType = detectImageMimeFromBuffer(buffer, resp.ContentType);
  if (!contentType) {
    throw Object.assign(new Error('S3 object is not a supported JPEG, PNG, or WebP image'), {
      statusCode: 415,
    });
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  if (photoCache.size >= CACHE_MAX_ITEMS) {
    const oldestKey = photoCache.keys().next().value;
    if (oldestKey) photoCache.delete(oldestKey);
  }
  photoCache.set(objectKey, {
    buffer,
    contentType,
    sha256,
    etag: resp.ETag,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return {
    buffer,
    contentType,
    sha256,
    etag: resp.ETag,
    cached: false,
  };
}
