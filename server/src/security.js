import crypto from 'node:crypto';
import { config } from './config.js';

// Password hashing via Node native scrypt (OWASP-recommended KDF, zero native build deps)
export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(String(plain), salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function randomId(prefix = 'id') {
  return `${prefix}-${crypto.randomUUID()}`;
}

// Strict file upload allowlist & limits
const ALLOWED_EXT_MIME = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  svg: ['image/svg+xml'],
  mp4: ['video/mp4'],
  webm: ['video/webm'],
  mov: ['video/quicktime']
};

export function validateUploadMeta({ fileName, mimeType, sizeBytes, purpose }) {
  const cleanName = String(fileName || '').replace(/[^\p{L}\p{N}._\-\s()]/gu, '_').slice(0, 140);
  const dot = cleanName.lastIndexOf('.');
  const ext = dot === -1 ? '' : cleanName.slice(dot + 1).toLowerCase();
  if (!ext || !ALLOWED_EXT_MIME[ext]) {
    return { ok: false, error: `Формат .${ext || '?'} не поддерживается` };
  }
  // Block SVG on untrusted uploads (only admin logo allowed if sanitized, prefer PNG/WebP)
  if (ext === 'svg' && purpose !== 'logo') {
    return { ok: false, error: 'SVG разрешён только для логотипа администратора' };
  }
  if (mimeType && !ALLOWED_EXT_MIME[ext].includes(mimeType.toLowerCase())) {
    return { ok: false, error: 'Недопустимый MIME-тип файла' };
  }
  const size = Number(sizeBytes || 0);
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: 'Пустой файл' };
  }
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext);
  const isVideo = ['mp4', 'webm', 'mov'].includes(ext);
  const maxBytes = isVideo
    ? config.limits.videoBytes
    : isImage
      ? config.limits.imageBytes
      : config.limits.docBytes;
  if (size > maxBytes) {
    return { ok: false, error: `Файл превышает лимит ${Math.round(maxBytes / 1024 / 1024)} МБ` };
  }
  return {
    ok: true,
    ext,
    cleanName,
    mimeType: mimeType || ALLOWED_EXT_MIME[ext][0],
    objectKey: `${purpose}/${crypto.randomUUID()}.${ext}`
  };
}

export function sanitizeExternalUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function csvCell(val) {
  let s = String(val == null ? '' : val).replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

// Strict CSRF check for mutating requests using cookie auth
export function verifyCsrf(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const xrw = req.headers['x-requested-with'];
  if (xrw !== 'reestroteka') return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      const allowed = new URL(config.appOrigin).origin;
      const reqOrig = new URL(origin).origin;
      if (reqOrig !== allowed && !reqOrig.startsWith('http://localhost:') && !reqOrig.startsWith('http://127.0.0.1:')) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

// Redis-backed sliding-window rate limiter with safe in-memory fallback
const memLimits = new Map();
export async function checkRateLimit(redisClient, key, maxHits, windowSec) {
  const fullKey = `reestroteka:rl:${key}`;
  try {
    const count = await redisClient.incr(fullKey);
    if (count === 1) await redisClient.expire(fullKey, windowSec);
    return count <= maxHits;
  } catch {
    const now = Date.now();
    const rec = memLimits.get(fullKey) || { count: 0, exp: now + windowSec * 1000 };
    if (now > rec.exp) {
      rec.count = 0;
      rec.exp = now + windowSec * 1000;
    }
    rec.count += 1;
    memLimits.set(fullKey, rec);
    return rec.count <= maxHits;
  }
}

export function setSessionCookie(reply, sid) {
  reply.setCookie(config.sessionCookieName, sid, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.sessionTtlSec
  });
}

export function clearSessionCookie(reply) {
  reply.clearCookie(config.sessionCookieName, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure
  });
}
