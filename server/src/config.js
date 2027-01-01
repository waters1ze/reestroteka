import fs from 'node:fs';
import path from 'node:path';

// Lightweight .env loader (no external dependency required)
function loadDotEnv() {
  const candidates = [path.resolve('.env'), path.resolve('..', '.env')];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, 'utf-8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && !(key in process.env)) process.env[key] = val;
    }
    break;
  }
}

loadDotEnv();

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  appOrigin: process.env.APP_ORIGIN || 'http://localhost:8080',
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProd,
  sessionCookieName: 'reestroteka_sid',
  sessionTtlSec: 60 * 60 * 24 * 7,
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  s3: {
    endpoint: process.env.S3_ENDPOINT || 'http://127.0.0.1:9000',
    publicEndpoint: process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || 'http://127.0.0.1:9000',
    region: process.env.S3_REGION || 'ru-central1',
    bucket: process.env.S3_BUCKET || 'reestroteka-media',
    accessKey: process.env.S3_ACCESS_KEY || '',
    secretKey: process.env.S3_SECRET_KEY || '',
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false'
  },
  limits: {
    docBytes: Number(process.env.MAX_DOC_BYTES || 25 * 1024 * 1024),
    imageBytes: Number(process.env.MAX_IMAGE_BYTES || 10 * 1024 * 1024),
    videoBytes: Number(process.env.MAX_VIDEO_BYTES || 100 * 1024 * 1024)
  },
  bootstrapAdmin: {
    login: process.env.BOOTSTRAP_ADMIN_LOGIN || 'admin',
    email: process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@example.ru',
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD || '',
    name: process.env.BOOTSTRAP_ADMIN_NAME || 'Главный администратор'
  },
  smartCaptchaKey: process.env.SMARTCAPTCHA_SERVER_KEY || ''
};
