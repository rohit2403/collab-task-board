import Redis from 'ioredis';
import { env } from './env.js';

// A single shared client for general use (refresh-token store, caching).
// Socket.io needs its own duplicated pub/sub pair — see sockets/index.js.
export const redis = new Redis(env.redisUrl, {
  lazyConnect: false,
  maxRetriesPerRequest: null,
});

redis.on('error', (err) => {
  // Don't crash the process on transient Redis errors; log and continue.
  console.error('[redis] connection error:', err.message);
});

export function createRedisClient() {
  return new Redis(env.redisUrl, { maxRetriesPerRequest: null });
}
