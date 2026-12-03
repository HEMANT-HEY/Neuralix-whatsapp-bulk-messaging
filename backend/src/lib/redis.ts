import IORedis from 'ioredis';
import { env } from '../config/env';

let redisInstance: IORedis | null = null;
let redisAvailable = false;

export function getRedisConnection(): IORedis {
  if (!redisInstance) {
    redisInstance = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 10) return null;
        return Math.min(times * 500, 5000);
      },
    });

    redisInstance.on('ready', () => {
      redisAvailable = true;
    });

    redisInstance.on('error', (err) => {
      redisAvailable = false;
      if (env.NODE_ENV !== 'test') {
        console.warn('[Redis] Connection warning:', err.message);
      }
    });

    redisInstance.on('close', () => {
      redisAvailable = false;
    });
  }

  return redisInstance;
}

export async function connectRedis(): Promise<boolean> {
  const conn = getRedisConnection();
  try {
    if (conn.status === 'wait') {
      await conn.connect();
    }
    await conn.ping();
    redisAvailable = true;
    return true;
  } catch (err) {
    redisAvailable = false;
    console.warn('[Redis] Could not connect to Redis:', (err as Error).message);
    return false;
  }
}

export function isRedisAvailable(): boolean {
  return redisAvailable;
}

