const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { errorResponse } = require('../utils/response');
const { MESSAGES } = require('../utils/constants');

/**
 * JWT Authentication Middleware
 * Verifies JWT token and attaches user to request object
 */
const auth = async (req, res, next) => {
  console.log(`🔐  AUTH middleware START: ${req.method} ${req.path}`);
  try {
    let token;

    // Get token from cookie (web) or Authorization header (mobile)
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
      console.log('🍪 Token from cookie');
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.replace('Bearer ', '');
      console.log('🎫 Token from Authorization header');
    } else if (
      req.method === 'GET' &&
      req.path === '/wells/export' &&
      typeof req.query.token === 'string' &&
      req.query.token.trim()
    ) {
      token = req.query.token.trim();
      console.log('🔗 Token from export query param');
    }

    // Check if token exists
    if (!token) {
      console.log('❌ No token found');
      return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
    }

    try {
      // Verify token
      console.log('🔍 Verifying token...');
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        issuer: 'mohua-wells-api',
        audience: 'mohua-wells-client'
      });
      console.log('✅ Token verified:', decoded.userId);

      // Get user from database
      console.log('👤 Fetching user from DB...');
      const user = await User.findById(decoded.userId);

      if (!user) {
        console.log('❌ User not found');
        return errorResponse(res, MESSAGES.ERROR.USER_NOT_FOUND, 401);
      }

      if (!user.isActive) {
        console.log('❌ User not active');
        return errorResponse(res, 'Account is deactivated', 401);
      }

      // Attach user to request object
      req.user = user;
      req.token = token;

      console.log(`✅ AUTH middleware PASS: ${user.email}`);
      next();

    } catch (jwtError) {
      console.error('JWT verification error:', jwtError.message);
      
      // Handle specific JWT errors
      if (jwtError.name === 'TokenExpiredError') {
        return errorResponse(res, 'Session expired. Please log in again.', 401);
      } else if (jwtError.name === 'JsonWebTokenError') {
        return errorResponse(res, 'Invalid token', 401);
      } else {
        return errorResponse(res, 'Token verification failed', 401);
      }
    }

  } catch (error) {
    console.error('Auth middleware error:', error);
    return errorResponse(res, 'Authentication failed', 500);
  }
};

/**
 * Optional Authentication Middleware
 * Attaches user to request if token is valid, but doesn't fail if no token
 */
const optionalAuth = async (req, res, next) => {
  try {
    let token;

    // Get token from cookie (web) or Authorization header (mobile)
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.replace('Bearer ', '');
    }

    // If no token, continue without user
    if (!token) {
      return next();
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        issuer: 'mohua-wells-api',
        audience: 'mohua-wells-client'
      });

      // Get user from database
      const user = await User.findById(decoded.userId);

      if (user && user.isActive) {
        req.user = user;
        req.token = token;
      }

    } catch (jwtError) {
      // Silently fail for optional auth
      console.warn('Optional auth token verification failed:', jwtError.message);
    }

    next();

  } catch (error) {
    console.error('Optional auth middleware error:', error);
    next(); // Continue without user
  }
};

/**
 * Session Validation Middleware
 * Checks if user session is still valid (not expired, user still active)
 */
const validateSession = async (req, res, next) => {
  try {
    if (!req.user) {
      return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
    }

    // Check if user is still active
    const currentUser = await User.findById(req.user._id);
    
    if (!currentUser || !currentUser.isActive) {
      return errorResponse(res, 'Session invalid - user not found or deactivated', 401);
    }

    // Update user object with latest data
    req.user = currentUser;
    
    next();

  } catch (error) {
    console.error('Session validation error:', error);
    return errorResponse(res, 'Session validation failed', 500);
  }
};

/**
 * Rate Limiting by User
 * Implements per-user rate limiting for authenticated requests
 */
const userRateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const userRequests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next();
    }

    const userId = req.user._id.toString();
    const now = Date.now();
    const windowStart = now - windowMs;

    // Get user's request history
    let userRequestHistory = userRequests.get(userId) || [];
    
    // Remove old requests outside the window
    userRequestHistory = userRequestHistory.filter(timestamp => timestamp > windowStart);
    
    // Check if user has exceeded rate limit
    if (userRequestHistory.length >= maxRequests) {
      return errorResponse(res, 'Rate limit exceeded for user', 429);
    }

    // Add current request
    userRequestHistory.push(now);
    userRequests.set(userId, userRequestHistory);

    // Clean up old entries periodically
    if (Math.random() < 0.01) { // 1% chance
      const cutoff = now - windowMs;
      for (const [key, requests] of userRequests.entries()) {
        const filteredRequests = requests.filter(timestamp => timestamp > cutoff);
        if (filteredRequests.length === 0) {
          userRequests.delete(key);
        } else {
          userRequests.set(key, filteredRequests);
        }
      }
    }

    next();
  };
};

/**
 * API Key Authentication (for external services)
 * Validates API key for service-to-service communication
 */
const apiKeyAuth = (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
      return errorResponse(res, 'API key required', 401);
    }

    // In production, validate against database of API keys
    // For development, use environment variable
    const validApiKey = process.env.API_KEY || 'development-api-key';

    if (apiKey !== validApiKey) {
      return errorResponse(res, 'Invalid API key', 401);
    }

    // Mark request as API authenticated
    req.isApiAuthenticated = true;
    
    next();

  } catch (error) {
    console.error('API key auth error:', error);
    return errorResponse(res, 'API authentication failed', 500);
  }
};

/**
 * Combined Authentication Middleware
 * Accepts either JWT token or API key
 */
const flexibleAuth = async (req, res, next) => {
  // Try API key first
  const apiKey = req.headers['x-api-key'];
  if (apiKey) {
    return apiKeyAuth(req, res, next);
  }

  // Fall back to JWT auth
  return auth(req, res, next);
};

module.exports = {
  auth,
  optionalAuth,
  validateSession,
  userRateLimit,
  apiKeyAuth,
  flexibleAuth
};