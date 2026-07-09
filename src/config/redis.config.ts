import { createClient } from 'redis';
import type { RedisClientType} from 'redis'
import { REDIS_KEYS } from '../constants/redisKeys.js';
import { ENV } from './env.js';
import logger from '../utils/logger.js';

export type AppRedisClient = RedisClientType;

const redisClient: AppRedisClient = createClient({
  socket: {
    host: ENV.REDIS_HOST ?? '127.0.0.1',
    port: ENV.REDIS_PORT ? Number(ENV.REDIS_PORT) : 6379,
    family: 4, // Force IPv4 to prevent IPv6 DNS resolution timeouts in Node 18+

    // ✅ Correct v4 reconnect strategy
    reconnectStrategy: (retries: number) => {
      logger.error(`🔄 Redis reconnecting... Attempt: ${retries}`);
      return Math.min(retries * 100, 3000); // max 3s
    },
  },
});

redisClient.on('connect', () => {
  logger.info('✅ Redis socket connected');
});

redisClient.on('ready', () => {
  logger.info('🚀 Redis ready to use');
});

redisClient.on('reconnecting', () => {
  logger.info('🔄 Redis reconnecting...');
});

redisClient.on('end', () => {
  logger.warn('🚫 Redis connection closed');
});

redisClient.on('error', (err: Error) => {
  logger.error(`❌ Redis Error: ${err.message}`);
});

export async function connectRedis(): Promise<void> {
  if (!redisClient.isOpen) {
    try {
      await redisClient.connect();
      logger.info('🔗 Redis connection established');
    } catch (error) {
      logger.error(`❌ Redis connection failed: ${error}`);
      throw error;
    }
  }
}

const shutdownRedis = async (): Promise<void> => {
  try {
    if (redisClient.isOpen) {
      await redisClient.quit();
      logger.info('👋 Redis disconnected gracefully');
    }
  } catch (error) {
    logger.error(`❌ Error while disconnecting Redis: ${error}`);
  } finally {
    process.exit(0);
  }
};

process.on('SIGINT', shutdownRedis);
process.on('SIGTERM', shutdownRedis);

export async function deleteByPattern(pattern: string): Promise<number> {
  if (!redisClient.isOpen) {
    logger.warn("⚠️ Redis client is not open, cannot delete by pattern");
    return 0;
  }

  let cursor: string = "0";
  let totalDeleted = 0;

  try {
    do {
      const { cursor: nextCursor, keys } = await redisClient.scan(cursor, {
        MATCH: pattern,
        COUNT: 100,
      });

      cursor = nextCursor;


      if (keys.length > 0) {
        const deletedCount = await redisClient.del(keys);
        totalDeleted += deletedCount;
      }
    } while (cursor !== "0");


    return totalDeleted;
  } catch (error) {
    logger.error(`❌ Error deleting Redis keys by pattern: ${error}`);
    return totalDeleted;
  }
}

export { redisClient, REDIS_KEYS };