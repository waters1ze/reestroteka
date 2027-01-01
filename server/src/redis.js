import Redis from 'ioredis';
import { config } from './config.js';

export const QUEUE_KEY = 'reestroteka:jobs';
export const CACHE_PUBLIC_PREFIX = 'reestroteka:pub:';

export const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true
});

redis.on('error', (err) => {
  if (!config.isProd) {
    console.warn('[redis]', err.message);
  }
});

export async function connectRedis() {
  try {
    await redis.connect();
  } catch (err) {
    console.warn('[redis] initial connect failed:', err.message);
  }
}

export async function invalidatePublicCache() {
  try {
    const keys = await redis.keys(`${CACHE_PUBLIC_PREFIX}*`);
    if (keys.length) await redis.del(...keys);
  } catch {}
}

export async function enqueueJob(job) {
  await redis.rpush(QUEUE_KEY, JSON.stringify(job));
}
