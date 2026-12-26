import { Redis } from 'ioredis';
import { env } from './env.js';

const options={lazyConnect:true,maxRetriesPerRequest:1,connectTimeout:5000,commandTimeout:3000,enableOfflineQueue:false};
export const redis=env.REDIS_URL?new Redis(env.REDIS_URL,options):new Redis({host:env.REDIS_HOST,port:env.REDIS_PORT,...options});
redis.on('error',()=>{}); // callers handle command failures and readiness; avoid repeated raw credential-bearing logs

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