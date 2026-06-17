const express = require('express')
const mongoose = require('mongoose')
const { logger, applicationMetrics, performanceMonitor } = require('../utils/logger')
const { successResponse, errorResponse } = require('../utils/response')

const router = express.Router()

// Basic health check
router.get('/', async (req, res) => {
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      version: process.env.npm_package_version || '1.0.0'
    }

    res.status(200).json(successResponse(health, 'Service is healthy'))
  } catch (error) {
    logger.error('Health check failed:', error)
    res.status(503).json(errorResponse('Service unhealthy', 503))
  }
})

// Detailed health check
router.get('/detailed', async (req, res) => {
  try {
    const checks = await Promise.allSettled([
      checkDatabase(),
      checkMemory(),
      checkDisk(),
      checkExternalServices()
    ])

    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      version: process.env.npm_package_version || '1.0.0',
      checks: {
        database: checks[0].status === 'fulfilled' ? checks[0].value : { status: 'unhealthy', error: checks[0].reason?.message },
        memory: checks[1].status === 'fulfilled' ? checks[1].value : { status: 'unhealthy', error: checks[1].reason?.message },
        disk: checks[2].status === 'fulfilled' ? checks[2].value : { status: 'unhealthy', error: checks[2].reason?.message },
        external: checks[3].status === 'fulfilled' ? checks[3].value : { status: 'unhealthy', error: checks[3].reason?.message }
      }
    }

    // Determine overall status
    const hasUnhealthyChecks = Object.values(health.checks).some(check => check.status === 'unhealthy')
    if (hasUnhealthyChecks) {
      health.status = 'degraded'
    }

    const statusCode = health.status === 'healthy' ? 200 : 503
    res.status(statusCode).json(successResponse(health, `Service is ${health.status}`))

  } catch (error) {
    logger.error('Detailed health check failed:', error)
    res.status(503).json(errorResponse('Health check failed', 503))
  }
})

// Metrics endpoint
router.get('/metrics', async (req, res) => {
  try {
    const metrics = {
      timestamp: new Date().toISOString(),
      application: applicationMetrics.getMetrics(),
      system: {
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        uptime: process.uptime(),
        platform: process.platform,
        nodeVersion: process.version
      },
      performance: {
        activeQueries: performanceMonitor.getActiveQueries()
      }
    }

    res.status(200).json(successResponse(metrics, 'Metrics retrieved'))
  } catch (error) {
    logger.error('Metrics retrieval failed:', error)
    res.status(500).json(errorResponse('Failed to retrieve metrics', 500))
  }
})

// Database health check
async function checkDatabase() {
  try {
    const dbState = mongoose.connection.readyState
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    }

    if (dbState !== 1) {
      throw new Error(`Database is ${states[dbState]}`)
    }

    // Test database operation
    const start = Date.now()
    await mongoose.connection.db.admin().ping()
    const responseTime = Date.now() - start

    return {
      status: 'healthy',
      responseTime,
      state: states[dbState],
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message
    }
  }
}

// Memory health check
async function checkMemory() {
  try {
    const memUsage = process.memoryUsage()
    const totalMemory = require('os').totalmem()
    const freeMemory = require('os').freemem()
    
    const memoryUsagePercent = ((memUsage.rss / totalMemory) * 100).toFixed(2)
    const systemMemoryUsagePercent = (((totalMemory - freeMemory) / totalMemory) * 100).toFixed(2)

    const status = memoryUsagePercent > 90 ? 'unhealthy' : 'healthy'

    return {
      status,
      usage: {
        rss: `${(memUsage.rss / 1024 / 1024).toFixed(2)} MB`,
        heapTotal: `${(memUsage.heapTotal / 1024 / 1024).toFixed(2)} MB`,
        heapUsed: `${(memUsage.heapUsed / 1024 / 1024).toFixed(2)} MB`,
        external: `${(memUsage.external / 1024 / 1024).toFixed(2)} MB`,
        processPercent: `${memoryUsagePercent}%`,
        systemPercent: `${systemMemoryUsagePercent}%`
      }
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message
    }
  }
}

// Disk health check
async function checkDisk() {
  try {
    const fs = require('fs').promises
    const path = require('path')
    
    // Check if we can write to the logs directory
    const logsDir = path.join(process.cwd(), 'logs')
    const testFile = path.join(logsDir, 'health-check.tmp')
    
    await fs.mkdir(logsDir, { recursive: true })
    await fs.writeFile(testFile, 'health check')
    await fs.unlink(testFile)

    return {
      status: 'healthy',
      writable: true
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message,
      writable: false
    }
  }
}

// External services health check
async function checkExternalServices() {
  try {
    const checks = []

    // Check Ollama AI Service
    try {
      const ollamaAIService = require('../services/ollamaAIService');
      const ollamaHealth = await ollamaAIService.getHealthStatus();
      checks.push(Promise.resolve(ollamaHealth));
    } catch (error) {
      checks.push(Promise.resolve({
        status: 'unhealthy',
        service: 'ollama',
        error: error.message
      }));
    }

    // Check if we have external service URLs configured
    if (process.env.EXTERNAL_API_URL) {
      // This would be your external internship API
      checks.push(checkExternalService('External API', process.env.EXTERNAL_API_URL))
    }

    if (process.env.STORAGE_PROVIDER === 'S3' && process.env.AWS_S3_BUCKET) {
      // Check S3 connectivity
      checks.push(checkS3Connectivity())
    }

    if (process.env.STORAGE_PROVIDER === 'AZURE' && process.env.AZURE_STORAGE_ACCOUNT) {
      // Check Azure connectivity
      checks.push(checkAzureConnectivity())
    }

    const results = await Promise.allSettled(checks)
    
    return {
      status: results.every(r => r.status === 'fulfilled' && r.value.status === 'healthy') ? 'healthy' : 'degraded',
      services: results.map((result, index) => ({
        name: result.value?.service || `Service ${index + 1}`,
        ...result.value
      }))
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message
    }
  }
}

// Check external service connectivity
async function checkExternalService(name, url) {
  try {
    const axios = require('axios')
    const start = Date.now()
    
    const response = await axios.get(url, { timeout: 5000 })
    const responseTime = Date.now() - start

    return {
      name,
      status: response.status === 200 ? 'healthy' : 'unhealthy',
      responseTime,
      statusCode: response.status
    }
  } catch (error) {
    return {
      name,
      status: 'unhealthy',
      error: error.message
    }
  }
}

// Check S3 connectivity
async function checkS3Connectivity() {
  try {
    // This is a placeholder - implement actual S3 health check
    return {
      name: 'AWS S3',
      status: 'healthy',
      message: 'S3 connectivity check not implemented'
    }
  } catch (error) {
    return {
      name: 'AWS S3',
      status: 'unhealthy',
      error: error.message
    }
  }
}

// Check Azure connectivity
async function checkAzureConnectivity() {
  try {
    // This is a placeholder - implement actual Azure health check
    return {
      name: 'Azure Storage',
      status: 'healthy',
      message: 'Azure connectivity check not implemented'
    }
  } catch (error) {
    return {
      name: 'Azure Storage',
      status: 'unhealthy',
      error: error.message
    }
  }
}

module.exports = router