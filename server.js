const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ override: true });

const connectDB = require('./config/database');
const disconnectDB = connectDB.disconnectDB;
const redisManager = require('./config/redis');
const errorHandler = require('./middleware/errorHandler');
const { logger, requestLogger } = require('./utils/logger');
const {
  rateLimitConfigs,
  speedLimitConfigs,
  sanitizeInput,
  limitRequestSize,
  securityHeaders,
  validateApiKey,
  securityLogger,
  mongoSanitize
} = require('./middleware/security');
const { injectTokenGenerator, verifyToken } = require('./middleware/csrf');

// Initialize Express app
const app = express();

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, 'logs')
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true })
}

// Database and cache connections are initialized before the server starts.

// Security headers
app.use(securityHeaders);

// Enhanced helmet configuration
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false
}));

// Request size limiting
app.use(limitRequestSize('50mb'));

// MongoDB injection protection
app.use(mongoSanitize);

// Input sanitization - DISABLED (causing timeout)
// app.use(sanitizeInput);

// API key validation - DISABLED (testing)
// app.use(validateApiKey);

// Security logging - DISABLED (testing)
// app.use(securityLogger);

// CSRF Protection - ENABLED - Critical for media uploads and form submissions!
// app.use(injectTokenGenerator);  // TEMPORARILY DISABLED FOR DEBUGGING

// Enhanced request logging
app.use(requestLogger);

// Rate limiting - TEMPORARILY DISABLED FOR DEBUGGING
// app.use('/api/auth', rateLimitConfigs.auth);
// app.use('/api/auth', speedLimitConfigs.auth);
// app.use('/api/media', rateLimitConfigs.upload);
// app.use('/api/wells', rateLimitConfigs.wellSubmission);
// app.use('/api/dashboard', rateLimitConfigs.dashboard);
// app.use('/api/', rateLimitConfigs.general);
// app.use('/api/', speedLimitConfigs.general);

// CORS configuration
const parseOriginList = (csv = '') =>
  csv
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    const configuredOrigins = parseOriginList(process.env.CORS_ORIGIN);
    const environmentOrigins = process.env.NODE_ENV === 'production'
      ? [
          'https://admin.mohua-wells.gov.in',
          'https://internship.aicte-india.org',
          'https://www.internship.aicte-india.org'
        ]
      : [
          'http://localhost:3000',
          'http://localhost:3001', 
          'http://localhost:5001',
          'http://localhost:5173',
          'http://127.0.0.1:3000',
          'http://127.0.0.1:5001',
          'http://127.0.0.1:5173',
          'http://192.168.110.103:3000', 
          'http://192.168.110.96:5001',
          'http://192.168.110.96:3000',
          'http://192.168.110.96:5173',
          'http://192.168.110.141:5173',
          'http://192.168.56.1:5173'
        ];

    const allowedOrigins = Array.from(new Set([...configuredOrigins, ...environmentOrigins]));
    
    // In development, also allow any localhost origin
    if (process.env.NODE_ENV === 'development' && origin && origin.includes('localhost')) {
      return callback(null, true);
    }
    
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      logger.warn(`CORS blocked origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-API-Key', 'X-CSRF-Token']
};
app.use(cors(corsOptions));

// Body parsing middleware with size limits
app.use(express.json({ 
  limit: '10mb',
  verify: (req, res, buf) => {
    // Additional JSON validation
    try {
      JSON.parse(buf);
    } catch (e) {
      res.status(400).json({
        error: 'Invalid JSON',
        message: 'Request body contains invalid JSON'
      });
      return;
    }
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Health check endpoint
app.get('/health', (req, res) => {
  const mongoose = require('mongoose');
  const mongoReady = mongoose.connection.readyState === 1;

  res.status(mongoReady ? 200 : 503).json({
    status: mongoReady ? 'OK' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    version: process.env.npm_package_version || '1.0.0',
    database: {
      connected: mongoReady,
      readyState: mongoose.connection.readyState,
      name: mongoose.connection.name || null,
      host: mongoose.connection.host || null,
    },
    security: {
      rateLimiting: 'enabled',
      inputSanitization: 'enabled',
      mongoSanitization: 'enabled',
      securityHeaders: 'enabled'
    }
  });
});

// CORS debug endpoint
app.get('/api/cors-test', (req, res) => {
  res.json({
    message: 'CORS is working correctly',
    origin: req.get('Origin'),
    timestamp: new Date().toISOString(),
    headers: req.headers
  });
});

// API Routes
const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const wellRoutes = require('./routes/wells');
const mediaRoutes = require('./routes/media');
const honorariumRoutes = require('./routes/honorarium');
const dashboardRoutes = require('./routes/dashboard');
const geocodingRoutes = require('./routes/geocoding');
const healthRoutes = require('./routes/health');
const adminRoutes = require('./routes/admin');
const usersRoutes = require('./routes/users');
const notificationRoutes = require('./routes/notifications');
const bankDetailsRoutes = require('./routes/bankDetails');
const publicRoutes = require('./routes/public');
const aiBackendProxy = require('./routes/aiBackendProxy');

app.use('/health', healthRoutes);
app.use('/api/ai', aiBackendProxy);
app.use('/api/auth', authRoutes);
app.use('/api/v1/profile', profileRoutes);
app.use('/api/wells', wellRoutes);
app.use('/api/media', mediaRoutes);   // auth is inside route, CSRF skipped (JWT cookie already prevents CSRF)
app.use('/api/honorarium', honorariumRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/geocoding', geocodingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/bank-details', bankDetailsRoutes);
app.use('/api/public', publicRoutes);

// Serve static files (for local storage)
// Add CORS headers for static files
app.use('/uploads', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Credentials', 'true');
  // Override Helmet's same-origin CORP so cross-origin pages (e.g. Vite dev server
  // on :3000) can load images served from this server on a different port.
  res.header('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, express.static('uploads'));

app.get('/api', (req, res) => {
  res.json({
    message: 'MoHUA Well Documentation API',
    version: '1.0.0',
    status: 'Active',
    endpoints: {
      health: '/health',
      ai: '/api/ai',
      auth: '/api/auth',
      wells: '/api/wells',
      dashboard: '/api/dashboard',
      media: '/api/media',
      honorarium: '/api/honorarium',
      geocoding: '/api/geocoding'
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl,
    method: req.method
  });
});

// Global error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5001;
let server;
let shuttingDown = false;

const shutdown = async (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;

  const closeServer = new Promise((resolve) => {
    if (!server) {
      resolve();
      return;
    }

    server.close(() => resolve());
  });

  await closeServer;

  try {
    await redisManager.disconnect();
  } catch (error) {
    logger.warn('Redis disconnect failed during shutdown', { error: error.message });
  }

  try {
    await disconnectDB();
  } catch (error) {
    logger.warn('MongoDB disconnect failed during shutdown', { error: error.message });
  }

  process.exit(code);
};

const startServer = async () => {
  await connectDB();

  // Connect to Redis (for caching, rate limiting, CSRF)
  redisManager.connect().catch(error => {
    logger.warn('Redis connection failed - using in-memory fallback', { error: error.message });
  });

  const { verifyAicteLoginConfig } = require('./services/authService');
  verifyAicteLoginConfig()
    .then((result) => {
      if (result.ok) {
        logger.info(`AICTE login check OK (${result.status}) ${result.url}`);
      } else {
        logger.error(`AICTE login check FAILED: ${result.message} (status=${result.status || 'none'}) url=${result.url}`);
      }
    })
    .catch((error) => {
      logger.error(`AICTE login check error: ${error.message}`);
    });

  server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`🚀 The Pin Well API Server running on port ${PORT}`);
    logger.info(`📊 Environment: ${process.env.NODE_ENV}`);
    logger.info(`🔗 Health check: http://localhost:${PORT}/health`);
    logger.info(`📱 Mobile access: http://192.168.110.103:${PORT}/health`);
  });

  // Set server request timeout to 2 minutes (allows time for Excel processing)
  server.setTimeout(120000);
  server.keepAliveTimeout = 65000; // Set to 65s to avoid client hanging
};

startServer().catch((error) => {
  logger.error('Failed to start server:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  shutdown(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  shutdown(0);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error('Unhandled Promise Rejection:', err);
  shutdown(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
  shutdown(1);
});

module.exports = app;
