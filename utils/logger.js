const winston = require('winston')
const path = require('path')

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
}

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white',
}

// Tell winston that you want to link the colors
winston.addColors(colors)

// Define format for logs
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.colorize({ all: true }),
  winston.format.printf(
    (info) => `${info.timestamp} ${info.level}: ${info.message}`,
  ),
)

// Define which transports the logger must use
const transports = [
  // Console transport
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }),
  
  // File transport for errors
  new winston.transports.File({
    filename: path.join('logs', 'error.log'),
    level: 'error',
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    )
  }),
  
  // File transport for all logs
  new winston.transports.File({
    filename: path.join('logs', 'combined.log'),
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    )
  }),
]

// Create the logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  levels,
  format,
  transports,
})

// Performance monitoring for geospatial queries
class PerformanceMonitor {
  constructor() {
    this.queryMetrics = new Map()
  }

  startQuery(queryId, queryType, params = {}) {
    this.queryMetrics.set(queryId, {
      type: queryType,
      params,
      startTime: Date.now(),
      memoryBefore: process.memoryUsage()
    })
  }

  endQuery(queryId, resultCount = 0, error = null) {
    const metric = this.queryMetrics.get(queryId)
    if (!metric) return

    const endTime = Date.now()
    const duration = endTime - metric.startTime
    const memoryAfter = process.memoryUsage()
    
    const logData = {
      queryId,
      type: metric.type,
      params: metric.params,
      duration,
      resultCount,
      memoryUsage: {
        before: metric.memoryBefore,
        after: memoryAfter,
        delta: {
          rss: memoryAfter.rss - metric.memoryBefore.rss,
          heapUsed: memoryAfter.heapUsed - metric.memoryBefore.heapUsed
        }
      },
      error: error ? error.message : null
    }

    // Log performance metrics
    if (duration > 1000) {
      logger.warn('Slow query detected', logData)
    } else {
      logger.info('Query completed', logData)
    }

    // Clean up
    this.queryMetrics.delete(queryId)
  }

  getActiveQueries() {
    return Array.from(this.queryMetrics.entries()).map(([id, metric]) => ({
      id,
      type: metric.type,
      duration: Date.now() - metric.startTime
    }))
  }
}

const performanceMonitor = new PerformanceMonitor()

// Application metrics
class ApplicationMetrics {
  constructor() {
    this.metrics = {
      requests: {
        total: 0,
        byEndpoint: new Map(),
        byStatus: new Map(),
        errors: 0
      },
      wells: {
        submitted: 0,
        approved: 0,
        rejected: 0
      },
      users: {
        active: 0,
        byRole: new Map()
      },
      performance: {
        avgResponseTime: 0,
        slowQueries: 0
      }
    }
  }

  incrementRequest(endpoint, statusCode) {
    this.metrics.requests.total++
    
    const endpointCount = this.metrics.requests.byEndpoint.get(endpoint) || 0
    this.metrics.requests.byEndpoint.set(endpoint, endpointCount + 1)
    
    const statusCount = this.metrics.requests.byStatus.get(statusCode) || 0
    this.metrics.requests.byStatus.set(statusCode, statusCount + 1)
    
    if (statusCode >= 400) {
      this.metrics.requests.errors++
    }
  }

  recordWellSubmission(status) {
    this.metrics.wells.submitted++
    if (status === 'approved') {
      this.metrics.wells.approved++
    } else if (status === 'rejected') {
      this.metrics.wells.rejected++
    }
  }

  updateUserMetrics(activeUsers, usersByRole) {
    this.metrics.users.active = activeUsers
    this.metrics.users.byRole = new Map(usersByRole)
  }

  recordSlowQuery() {
    this.metrics.performance.slowQueries++
  }

  getMetrics() {
    return {
      ...this.metrics,
      requests: {
        ...this.metrics.requests,
        byEndpoint: Object.fromEntries(this.metrics.requests.byEndpoint),
        byStatus: Object.fromEntries(this.metrics.requests.byStatus)
      },
      users: {
        ...this.metrics.users,
        byRole: Object.fromEntries(this.metrics.users.byRole)
      }
    }
  }

  reset() {
    this.metrics = {
      requests: {
        total: 0,
        byEndpoint: new Map(),
        byStatus: new Map(),
        errors: 0
      },
      wells: {
        submitted: 0,
        approved: 0,
        rejected: 0
      },
      users: {
        active: 0,
        byRole: new Map()
      },
      performance: {
        avgResponseTime: 0,
        slowQueries: 0
      }
    }
  }
}

const applicationMetrics = new ApplicationMetrics()

// Request logging middleware
const requestLogger = (req, res, next) => {
  const start = Date.now()
  
  // Log request
  logger.http(`${req.method} ${req.originalUrl}`, {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id
  })

  // Override res.end to log response
  const originalEnd = res.end
  res.end = function(...args) {
    const duration = Date.now() - start
    
    logger.http(`${req.method} ${req.originalUrl} - ${res.statusCode} - ${duration}ms`, {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration,
      ip: req.ip,
      userId: req.user?.id
    })

    // Update metrics
    applicationMetrics.incrementRequest(req.originalUrl, res.statusCode)
    
    if (duration > 1000) {
      applicationMetrics.recordSlowQuery()
    }

    originalEnd.apply(this, args)
  }

  next()
}

module.exports = {
  logger,
  performanceMonitor,
  applicationMetrics,
  requestLogger
}