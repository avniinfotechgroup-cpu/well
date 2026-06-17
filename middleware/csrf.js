/**
 * CSRF Protection Middleware
 * Protects against Cross-Site Request Forgery attacks
 * Uses Redis for distributed token storage (with in-memory fallback)
 */

const crypto = require('crypto');
const { logger } = require('../utils/logger');
const redisManager = require('../config/redis');

class CSRFProtection {
  constructor() {
    this.tokens = new Map(); // In-memory fallback
    this.tokenExpiry = 1800000; // 30 minutes in milliseconds
    this.redisKeyPrefix = 'csrf:';
    this.redisExpirySeconds = 1800; // 30 minutes in seconds
    
    // Clean up expired in-memory tokens every 10 minutes
    setInterval(() => this.cleanupExpiredTokens(), 600000);
  }

  /**
   * Generate CSRF token
   * @param {String} sessionId - User session ID
   * @returns {String} CSRF token
   */
  async generateToken(sessionId) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenData = {
      sessionId,
      expiry: Date.now() + this.tokenExpiry
    };

    // Try to store in Redis first
    if (redisManager.isAvailable()) {
      try {
        const redisKey = `${this.redisKeyPrefix}${token}`;
        await redisManager.set(redisKey, tokenData, this.redisExpirySeconds);
        logger.info('CSRF token generated (Redis)', { sessionId });
        return token;
      } catch (error) {
        logger.warn('Redis unavailable, falling back to in-memory', { error: error.message });
      }
    }

    // Fallback to in-memory storage
    this.tokens.set(token, tokenData);
    logger.info('CSRF token generated (in-memory)', { sessionId });
    return token;
  }

  /**
   * Validate CSRF token
   * @param {String} token - CSRF token to validate
   * @param {String} sessionId - User session ID
   * @returns {Boolean} True if valid
   */
  async validateToken(token, sessionId) {
    // Try Redis first
    if (redisManager.isAvailable()) {
      try {
        const redisKey = `${this.redisKeyPrefix}${token}`;
        const tokenData = await redisManager.get(redisKey);

        if (!tokenData) {
          logger.warn('CSRF token not found in Redis', { token: token.substring(0, 8) });
          return false;
        }

        if (tokenData.expiry < Date.now()) {
          await redisManager.del(redisKey);
          logger.warn('CSRF token expired (Redis)', { sessionId });
          return false;
        }

        if (tokenData.sessionId !== sessionId) {
          logger.error('CSRF token session mismatch (Redis)', { 
            expected: sessionId, 
            found: tokenData.sessionId 
          });
          return false;
        }

        // Token valid - delete it (one-time use)
        await redisManager.del(redisKey);
        logger.info('CSRF token validated and consumed (Redis)', { sessionId });
        return true;
      } catch (error) {
        logger.warn('Redis error during validation, checking in-memory', { error: error.message });
      }
    }

    // Fallback to in-memory validation
    const tokenData = this.tokens.get(token);

    if (!tokenData) {
      logger.warn('CSRF token not found (in-memory)', { token: token.substring(0, 8) });
      return false;
    }

    if (tokenData.expiry < Date.now()) {
      this.tokens.delete(token);
      logger.warn('CSRF token expired (in-memory)', { sessionId });
      return false;
    }

    if (tokenData.sessionId !== sessionId) {
      logger.error('CSRF token session mismatch (in-memory)', { 
        expected: sessionId, 
        found: tokenData.sessionId 
      });
      return false;
    }

    // Token valid - delete it (one-time use)
    this.tokens.delete(token);
    logger.info('CSRF token validated and consumed (in-memory)', { sessionId });
    return true;
  }

  /**
   * Clean up expired tokens
   */
  cleanupExpiredTokens() {
    const now = Date.now();
    let cleaned = 0;

    for (const [token, data] of this.tokens.entries()) {
      if (data.expiry < now) {
        this.tokens.delete(token);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.info(`Cleaned ${cleaned} expired CSRF tokens`);
    }
  }

  /**
   * Middleware: Generate and attach CSRF token to response
   */
  attachToken() {
    return async (req, res, next) => {
      // Skip for GET, HEAD, OPTIONS
      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
      }

      // Generate token for authenticated users
      if (req.user) {
        const sessionId = req.user.id || req.user._id.toString();
        const token = await this.generateToken(sessionId);
        
        // Attach to response header
        res.set('X-CSRF-Token', token);
      }

      next();
    };
  }

  /**
   * Middleware: Verify CSRF token on state-changing requests
   */
  verifyToken() {
    return async (req, res, next) => {
      console.log(`[CSRF] verifyToken START: ${req.method} ${req.path}`);
      
      // Skip for safe methods
      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        console.log(`[CSRF] Skipping ${req.method} request - safe method`);
        return next();
      }

      // Skip for health check routes
      if (req.path.startsWith('/health')) {
        console.log(`[CSRF] Skipping health check`);
        return next();
      }

      console.log(`[CSRF] Verifying token for ${req.method} ${req.path}`)

      // Require authentication first
      if (!req.user) {
        console.error('[CSRF] No authenticated user found')
        logger.error('CSRF verification failed: No authenticated user');
        return res.status(401).json({ 
          success: false, 
          message: 'Authentication required' 
        });
      }

      const token = req.headers['x-csrf-token'] || req.body._csrf;
      
      console.log(`[CSRF] Token from header: ${req.headers['x-csrf-token'] ? 'YES' : 'NO'}`)
      console.log(`[CSRF] Token from body: ${req.body._csrf ? 'YES' : 'NO'}`)
      
      if (!token) {
        console.error('[CSRF] No CSRF token provided for', {
          path: req.path,
          method: req.method,
          headers: Object.keys(req.headers),
          hasXCSRFToken: !!req.headers['x-csrf-token'],
          hasCookie: !!req.headers.cookie
        })
        logger.error('CSRF verification failed: No token provided', {
          path: req.path,
          method: req.method
        });
        return res.status(403).json({ 
          success: false, 
          message: 'CSRF token missing' 
        });
      }

      const sessionId = req.user.id || req.user._id.toString();
      const isValid = await this.validateToken(token, sessionId);

      console.log(`[CSRF] Token validation result: ${isValid}`)

      if (!isValid) {
        console.error('[CSRF] Invalid token for', {
          path: req.path,
          method: req.method,
          user: sessionId
        })
        logger.error('CSRF verification failed: Invalid token', {
          path: req.path,
          method: req.method,
          user: sessionId
        });
        return res.status(403).json({ 
          success: false, 
          message: 'Invalid CSRF token' 
        });
      }

      next();
    };
  }

  /**
   * Middleware: Attach token generator to req object
   */
  injectTokenGenerator() {
    return (req, res, next) => {
      req.csrfToken = async () => {
        if (!req.user) {
          throw new Error('Cannot generate CSRF token without authentication');
        }
        const sessionId = req.user.id || req.user._id.toString();
        return await this.generateToken(sessionId);
      };
      next();
    };
  }
}

// Singleton instance
const csrfProtection = new CSRFProtection();

module.exports = {
  attachToken: csrfProtection.attachToken.bind(csrfProtection),
  verifyToken: csrfProtection.verifyToken.bind(csrfProtection),
  injectTokenGenerator: csrfProtection.injectTokenGenerator.bind(csrfProtection),
  generateToken: (sessionId) => csrfProtection.generateToken(sessionId),
  validateToken: (token, sessionId) => csrfProtection.validateToken(token, sessionId)
};
