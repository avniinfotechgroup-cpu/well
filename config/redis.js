/**
 * Redis Configuration
 * Manages Redis connection for caching, rate limiting, and session storage
 */

const redis = require('redis');
const { logger } = require('../utils/logger');

class RedisManager {
  constructor() {
    this.client = null;
    this.isConnected = false;
  }

  /**
   * Initialize Redis connection
   */
  async connect() {
    try {
      // Check if Redis is configured
      if (!process.env.REDIS_URL && !process.env.REDIS_HOST) {
        logger.warn('Redis not configured - using in-memory fallback');
        return null;
      }

      const redisConfig = {
        url: process.env.REDIS_URL || `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`,
        socket: {
          connectTimeout: 5000,
          reconnectStrategy: (retries) => {
            if (retries > 10) {
              logger.error('Redis max reconnection attempts reached');
              return new Error('Max reconnection attempts reached');
            }
            // Exponential backoff
            return Math.min(retries * 100, 3000);
          }
        }
      };

      // Add password if configured
      if (process.env.REDIS_PASSWORD) {
        redisConfig.password = process.env.REDIS_PASSWORD;
      }

      // Add database selection if configured
      if (process.env.REDIS_DB) {
        redisConfig.database = parseInt(process.env.REDIS_DB);
      }

      // Create Redis client
      this.client = redis.createClient(redisConfig);

      // Event handlers
      this.client.on('connect', () => {
        logger.info('Redis connection established');
      });

      this.client.on('ready', () => {
        this.isConnected = true;
        logger.info('Redis client ready');
      });

      this.client.on('error', (error) => {
        logger.error('Redis error', { error: error.message });
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        logger.warn('Redis reconnecting...');
      });

      this.client.on('end', () => {
        logger.warn('Redis connection closed');
        this.isConnected = false;
      });

      // Connect to Redis
      await this.client.connect();

      logger.info('Redis initialized successfully', {
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379,
        db: process.env.REDIS_DB || 0
      });

      return this.client;

    } catch (error) {
      logger.error('Failed to connect to Redis', { error: error.message });
      this.client = null;
      this.isConnected = false;
      return null;
    }
  }

  /**
   * Get Redis client (creates connection if not exists)
   */
  async getClient() {
    if (!this.client || !this.isConnected) {
      await this.connect();
    }
    return this.client;
  }

  /**
   * Check if Redis is available
   */
  isAvailable() {
    return this.client !== null && this.isConnected;
  }

  /**
   * Set key with optional expiry
   */
  async set(key, value, expirySeconds = null) {
    try {
      if (!this.isAvailable()) {
        logger.warn('Redis not available for SET operation');
        return false;
      }

      const serializedValue = typeof value === 'object' ? JSON.stringify(value) : value.toString();

      if (expirySeconds) {
        await this.client.setEx(key, expirySeconds, serializedValue);
      } else {
        await this.client.set(key, serializedValue);
      }

      return true;
    } catch (error) {
      logger.error('Redis SET error', { key, error: error.message });
      return false;
    }
  }

  /**
   * Get value by key
   */
  async get(key) {
    try {
      if (!this.isAvailable()) {
        logger.warn('Redis not available for GET operation');
        return null;
      }

      const value = await this.client.get(key);
      
      if (!value) return null;

      // Try to parse as JSON
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    } catch (error) {
      logger.error('Redis GET error', { key, error: error.message });
      return null;
    }
  }

  /**
   * Delete key
   */
  async del(key) {
    try {
      if (!this.isAvailable()) {
        return false;
      }

      await this.client.del(key);
      return true;
    } catch (error) {
      logger.error('Redis DEL error', { key, error: error.message });
      return false;
    }
  }

  /**
   * Check if key exists
   */
  async exists(key) {
    try {
      if (!this.isAvailable()) {
        return false;
      }

      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXISTS error', { key, error: error.message });
      return false;
    }
  }

  /**
   * Increment value
   */
  async incr(key) {
    try {
      if (!this.isAvailable()) {
        return null;
      }

      return await this.client.incr(key);
    } catch (error) {
      logger.error('Redis INCR error', { key, error: error.message });
      return null;
    }
  }

  /**
   * Set expiry on key
   */
  async expire(key, seconds) {
    try {
      if (!this.isAvailable()) {
        return false;
      }

      await this.client.expire(key, seconds);
      return true;
    } catch (error) {
      logger.error('Redis EXPIRE error', { key, error: error.message });
      return false;
    }
  }

  /**
   * Get keys matching pattern
   */
  async keys(pattern) {
    try {
      if (!this.isAvailable()) {
        return [];
      }

      return await this.client.keys(pattern);
    } catch (error) {
      logger.error('Redis KEYS error', { pattern, error: error.message });
      return [];
    }
  }

  /**
   * Flush all keys (use with caution)
   */
  async flushAll() {
    try {
      if (!this.isAvailable()) {
        return false;
      }

      await this.client.flushAll();
      logger.warn('Redis: All keys flushed');
      return true;
    } catch (error) {
      logger.error('Redis FLUSHALL error', { error: error.message });
      return false;
    }
  }

  /**
   * Get server info
   */
  async info() {
    try {
      if (!this.isAvailable()) {
        return null;
      }

      return await this.client.info();
    } catch (error) {
      logger.error('Redis INFO error', { error: error.message });
      return null;
    }
  }

  /**
   * Close Redis connection
   */
  async disconnect() {
    try {
      if (this.client) {
        await this.client.quit();
        this.client = null;
        this.isConnected = false;
        logger.info('Redis connection closed gracefully');
      }
    } catch (error) {
      logger.error('Error closing Redis connection', { error: error.message });
    }
  }
}

// Singleton instance
const redisManager = new RedisManager();

module.exports = redisManager;
