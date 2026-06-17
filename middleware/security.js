const rateLimit = require('express-rate-limit');
const slowDown = require('express-slow-down');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss');
const validator = require('validator');
const { MESSAGES } = require('../utils/constants');

/**
 * Rate limiting configurations for different endpoints
 */
const rateLimitConfigs = {
  // General API rate limiting
  general: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    message: {
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: '15 minutes'
    },
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => {
      // Skip rate limiting for health checks
      return req.path === '/health';
    }
  }),

  // Authentication endpoints - stricter limits
  auth: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'development' ? 1000 : 10, // Higher limit for development
    message: {
      error: 'Too many authentication attempts, please try again later.',
      retryAfter: '15 minutes'
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true // Don't count successful requests
  }),

  // File upload endpoints - very strict limits
  upload: rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 20, // Limit each IP to 20 uploads per hour
    message: {
      error: 'Too many file uploads, please try again later.',
      retryAfter: '1 hour'
    },
    standardHeaders: true,
    legacyHeaders: false
  }),

  // Well submission - moderate limits
  wellSubmission: rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10, // Limit each IP to 10 well submissions per hour
    message: {
      error: 'Too many well submissions, please try again later.',
      retryAfter: '1 hour'
    },
    standardHeaders: true,
    legacyHeaders: false
  }),

  // Dashboard and analytics - higher limits
  dashboard: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200, // Higher limit for dashboard requests
    message: {
      error: 'Too many dashboard requests, please try again later.',
      retryAfter: '15 minutes'
    },
    standardHeaders: true,
    legacyHeaders: false
  })
};

/**
 * Speed limiting (progressive delays)
 */
const speedLimitConfigs = {
  general: slowDown({
    windowMs: 15 * 60 * 1000, // 15 minutes
    delayAfter: 50, // Allow 50 requests per windowMs without delay
    delayMs: () => 500, // Add 500ms delay per request after delayAfter
    maxDelayMs: 20000, // Maximum delay of 20 seconds
    skip: (req) => {
      return req.path === '/health';
    },
    validate: { delayMs: false } // Disable warning
  }),

  auth: slowDown({
    windowMs: 15 * 60 * 1000, // 15 minutes
    delayAfter: 5, // Allow 5 requests per windowMs without delay
    delayMs: () => 1000, // Add 1s delay per request after delayAfter
    maxDelayMs: 10000, // Maximum delay of 10 seconds
    validate: { delayMs: false } // Disable warning
  })
};

/**
 * Input sanitization middleware
 */
const sanitizeInput = (req, res, next) => {
  try {
    // Sanitize request body
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeObject(req.body);
    }

    // Sanitize query parameters
    if (req.query && typeof req.query === 'object') {
      req.query = sanitizeObject(req.query);
    }

    // Sanitize URL parameters
    if (req.params && typeof req.params === 'object') {
      req.params = sanitizeObject(req.params);
    }

    next();
  } catch (error) {
    console.error('Input sanitization error:', error);
    return res.status(400).json({
      error: 'Invalid input data',
      message: 'Request contains potentially harmful content'
    });
  }
};

/**
 * Recursively sanitize an object
 * @param {Object} obj - Object to sanitize
 * @returns {Object} Sanitized object
 */
function sanitizeObject(obj) {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeObject(item));
  }

  if (typeof obj === 'object') {
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      // Sanitize key
      const cleanKey = sanitizeString(key);
      
      if (typeof value === 'string') {
        sanitized[cleanKey] = sanitizeString(value);
      } else if (typeof value === 'object') {
        sanitized[cleanKey] = sanitizeObject(value);
      } else {
        sanitized[cleanKey] = value;
      }
    }
    return sanitized;
  }

  if (typeof obj === 'string') {
    return sanitizeString(obj);
  }

  return obj;
}

/**
 * Sanitize a string value
 * @param {String} str - String to sanitize
 * @returns {String} Sanitized string
 */
function sanitizeString(str) {
  if (typeof str !== 'string') {
    return str;
  }

  // Remove XSS attempts
  let cleaned = xss(str, {
    whiteList: {}, // No HTML tags allowed
    stripIgnoreTag: true,
    stripIgnoreTagBody: ['script']
  });

  // Additional sanitization
  cleaned = cleaned
    .replace(/[<>]/g, '') // Remove any remaining angle brackets
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+\s*=/gi, '') // Remove event handlers
    .trim();

  return cleaned;
}

/**
 * Validate geographic coordinates
 * @param {Number} latitude - Latitude value
 * @param {Number} longitude - Longitude value
 * @returns {Boolean} True if coordinates are valid for India
 */
function validateIndianCoordinates(latitude, longitude) {
  // Basic coordinate validation
  if (!validator.isFloat(String(latitude), { min: -90, max: 90 })) {
    return false;
  }
  
  if (!validator.isFloat(String(longitude), { min: -180, max: 180 })) {
    return false;
  }

  // India's approximate bounding box
  const INDIA_BOUNDS = {
    north: 37.6,
    south: 6.4,
    east: 97.25,
    west: 68.7
  };

  // Check if coordinates are within India's bounds
  if (latitude < INDIA_BOUNDS.south || latitude > INDIA_BOUNDS.north) {
    return false;
  }

  if (longitude < INDIA_BOUNDS.west || longitude > INDIA_BOUNDS.east) {
    return false;
  }

  return true;
}

/**
 * Geographic coordinate validation middleware
 */
const validateCoordinates = (req, res, next) => {
  try {
    const { latitude, longitude } = req.body;

    if (latitude !== undefined && longitude !== undefined) {
      if (!validateIndianCoordinates(latitude, longitude)) {
        return res.status(400).json({
          error: 'Invalid coordinates',
          message: 'Coordinates must be within Indian geographical boundaries'
        });
      }
    }

    next();
  } catch (error) {
    console.error('Coordinate validation error:', error);
    return res.status(400).json({
      error: 'Coordinate validation failed',
      message: 'Invalid coordinate format'
    });
  }
};

/**
 * File upload security validation
 */
const validateFileUpload = (req, res, next) => {
  try {
    if (!req.files && !req.file) {
      return next();
    }

    // upload.fields() returns an object { fieldName: [file, ...] }, flatten it into an array
    let files;
    if (req.file) {
      files = [req.file];
    } else if (Array.isArray(req.files)) {
      files = req.files;
    } else {
      files = Object.values(req.files).flat();
    }
    const allowedMimeTypes = [
      'image/jpeg',
      'image/jpg', 
      'image/png',
      'image/webp',
      'video/mp4',
      'video/quicktime',
      'video/x-msvideo'
    ];

    const maxFileSize = 10 * 1024 * 1024; // 10MB
    const maxImageSize = 5 * 1024 * 1024; // 5MB for images
    const maxVideoSize = 50 * 1024 * 1024; // 50MB for videos

    for (const file of files) {
      // Check MIME type
      if (!allowedMimeTypes.includes(file.mimetype)) {
        return res.status(400).json({
          error: 'Invalid file type',
          message: `File type ${file.mimetype} is not allowed`
        });
      }

      // Check file size based on type
      if (file.mimetype.startsWith('image/')) {
        if (file.size > maxImageSize) {
          return res.status(400).json({
            error: 'File too large',
            message: 'Image files must be smaller than 5MB'
          });
        }
      } else if (file.mimetype.startsWith('video/')) {
        if (file.size > maxVideoSize) {
          return res.status(400).json({
            error: 'File too large',
            message: 'Video files must be smaller than 50MB'
          });
        }
      }

      // Check for potentially dangerous file extensions
      const dangerousExtensions = ['.exe', '.bat', '.cmd', '.scr', '.pif', '.com'];
      const fileExtension = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));
      
      if (dangerousExtensions.includes(fileExtension)) {
        return res.status(400).json({
          error: 'Dangerous file type',
          message: 'File extension not allowed for security reasons'
        });
      }

      // Validate filename
      if (!validator.isLength(file.originalname, { min: 1, max: 255 })) {
        return res.status(400).json({
          error: 'Invalid filename',
          message: 'Filename must be between 1 and 255 characters'
        });
      }
    }

    next();
  } catch (error) {
    console.error('File upload validation error:', error);
    return res.status(400).json({
      error: 'File validation failed',
      message: 'Unable to validate uploaded files'
    });
  }
};

/**
 * Request size limiting middleware
 */
const limitRequestSize = (maxSize = '10mb') => {
  return (req, res, next) => {
    const contentLength = parseInt(req.get('Content-Length') || '0');
    const maxBytes = parseSize(maxSize);

    if (contentLength > maxBytes) {
      return res.status(413).json({
        error: 'Request too large',
        message: `Request size exceeds ${maxSize} limit`
      });
    }

    next();
  };
};

/**
 * Parse size string to bytes
 * @param {String} size - Size string (e.g., '10mb', '1gb')
 * @returns {Number} Size in bytes
 */
function parseSize(size) {
  const units = {
    b: 1,
    kb: 1024,
    mb: 1024 * 1024,
    gb: 1024 * 1024 * 1024
  };

  const match = size.toLowerCase().match(/^(\d+(?:\.\d+)?)(b|kb|mb|gb)$/);
  if (!match) {
    throw new Error('Invalid size format');
  }

  const [, value, unit] = match;
  return parseFloat(value) * units[unit];
}

/**
 * Security headers middleware
 */
const securityHeaders = (req, res, next) => {
  // Content Security Policy
  res.setHeader('Content-Security-Policy', 
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: https:; " +
    "font-src 'self'; " +
    "connect-src 'self'; " +
    "frame-ancestors 'none';"
  );

  // Additional security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  next();
};

/**
 * API key validation middleware (for external integrations)
 */
const validateApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  const validApiKeys = process.env.VALID_API_KEYS ? process.env.VALID_API_KEYS.split(',') : [];

  if (req.path.startsWith('/api/external/') && validApiKeys.length > 0) {
    if (!apiKey || !validApiKeys.includes(apiKey)) {
      return res.status(401).json({
        error: 'Invalid API key',
        message: 'Valid API key required for external API access'
      });
    }
  }

  next();
};

/**
 * Request logging for security monitoring
 */
const securityLogger = (req, res, next) => {
  const startTime = Date.now();
  
  // Log suspicious patterns
  const suspiciousPatterns = [
    /\.\./,  // Directory traversal
    /<script/i,  // XSS attempts
    /union.*select/i,  // SQL injection
    /javascript:/i,  // JavaScript protocol
    /eval\(/i,  // Code execution
    /exec\(/i   // Command execution
  ];

  const requestData = JSON.stringify({
    body: req.body,
    query: req.query,
    params: req.params
  });

  const isSuspicious = suspiciousPatterns.some(pattern => pattern.test(requestData));

  if (isSuspicious) {
    console.warn('🚨 Suspicious request detected:', {
      ip: req.ip,
      method: req.method,
      path: req.path,
      userAgent: req.get('User-Agent'),
      timestamp: new Date().toISOString(),
      body: req.body,
      query: req.query
    });
  }

  // Log response time and status
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    
    if (duration > 5000 || res.statusCode >= 400) {
      console.log('📊 Request completed:', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        duration: `${duration}ms`,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
    }
  });

  next();
};

module.exports = {
  rateLimitConfigs,
  speedLimitConfigs,
  sanitizeInput,
  validateCoordinates,
  validateFileUpload,
  limitRequestSize,
  securityHeaders,
  validateApiKey,
  securityLogger,
  mongoSanitize: mongoSanitize(),
  validateIndianCoordinates
};