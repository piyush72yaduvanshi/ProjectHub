import { Redis } from 'ioredis';
import { env } from './env.js';

export const redis = new Redis({
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  lazyConnect: true,
  maxRetriesPerRequest: 3,
});

export const connectRedis = async () => {
  try {
    if (redis.status === 'wait' || redis.status === 'end') {
      await redis.connect();
    }
    return true;
  } catch (err) {
    console.warn(`⚠️ Redis not reachable (${err.message}) - caching disabled temporarily`);
    return false;
  }
};