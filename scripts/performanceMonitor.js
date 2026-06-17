const mongoose = require('mongoose')
const { dbOptimizer } = require('../utils/dbOptimization')
const { cache } = require('../utils/cache')
const { logger } = require('../utils/logger')

// Load models to register schemas
require('../models/User')
require('../models/Well')
require('../models/Honorarium')

require('dotenv').config()

/**
 * Performance monitoring and optimization script
 * Run this periodically to monitor and optimize system performance
 */
class PerformanceMonitor {
  constructor() {
    this.metrics = {
      database: {},
      cache: {},
      queries: [],
      recommendations: []
    }
  }

  async initialize() {
    try {
      // Connect to MongoDB
      await mongoose.connect(process.env.MONGODB_URI, {
        maxPoolSize: 10,
        minPoolSize: 2,
        maxIdleTimeMS: 30000,
        serverSelectionTimeoutMS: 5000
      })
      
      logger.info('Connected to MongoDB for performance monitoring')
      
      // Initialize database optimizations
      await dbOptimizer.initializeOptimizations()
      
    } catch (error) {
      logger.error('Failed to initialize performance monitor:', error)
      throw error
    }
  }

  async collectDatabaseMetrics() {
    try {
      logger.info('Collecting database performance metrics...')
      
      // Get database performance metrics
      this.metrics.database = await dbOptimizer.getPerformanceMetrics()
      
      // Analyze query performance
      this.metrics.queries = await dbOptimizer.analyzeQueryPerformance()
      
      // Log database metrics
      if (this.metrics.database) {
        logger.info('Database Metrics:', {
          collections: this.metrics.database.database.collections,
          totalObjects: this.metrics.database.database.objects,
          dataSize: `${(this.metrics.database.database.dataSize / 1024 / 1024).toFixed(2)}MB`,
          indexSize: `${(this.metrics.database.database.indexSize / 1024 / 1024).toFixed(2)}MB`,
          activeOperations: this.metrics.database.activeOperations,
          slowOperations: this.metrics.database.slowOperations
        })
      }
      
    } catch (error) {
      logger.error('Error collecting database metrics:', error)
    }
  }

  async collectCacheMetrics() {
    try {
      logger.info('Collecting cache performance metrics...')
      
      // Get cache statistics
      this.metrics.cache = cache.getStats()
      
      // Log cache metrics
      Object.entries(this.metrics.cache).forEach(([cacheType, stats]) => {
        logger.info(`Cache Metrics - ${cacheType}:`, {
          keys: stats.keys,
          hits: stats.hits,
          misses: stats.misses,
          hitRate: stats.hits > 0 ? ((stats.hits / (stats.hits + stats.misses)) * 100).toFixed(2) + '%' : '0%',
          ksize: stats.ksize,
          vsize: stats.vsize
        })
      })
      
    } catch (error) {
      logger.error('Error collecting cache metrics:', error)
    }
  }

  async generateRecommendations() {
    try {
      logger.info('Generating performance recommendations...')
      
      const recommendations = []
      
      // Database recommendations
      if (this.metrics.database) {
        const { database, collections, slowOperations } = this.metrics.database
        
        // Check for slow operations
        if (slowOperations > 0) {
          recommendations.push({
            type: 'database',
            priority: 'high',
            issue: `${slowOperations} slow operations detected`,
            recommendation: 'Review and optimize slow queries, consider adding indexes'
          })
        }
        
        // Check index usage efficiency
        Object.entries(collections).forEach(([collectionName, stats]) => {
          const indexRatio = stats.totalIndexSize / stats.size
          if (indexRatio > 0.5) {
            recommendations.push({
              type: 'database',
              priority: 'medium',
              issue: `High index-to-data ratio (${(indexRatio * 100).toFixed(1)}%) in ${collectionName}`,
              recommendation: 'Review index usage and remove unused indexes'
            })
          }
        })
        
        // Check data size growth
        if (database.dataSize > 1024 * 1024 * 1024) { // > 1GB
          recommendations.push({
            type: 'database',
            priority: 'medium',
            issue: `Large database size: ${(database.dataSize / 1024 / 1024 / 1024).toFixed(2)}GB`,
            recommendation: 'Consider data archiving or partitioning strategies'
          })
        }
      }
      
      // Cache recommendations
      Object.entries(this.metrics.cache).forEach(([cacheType, stats]) => {
        const hitRate = stats.hits > 0 ? (stats.hits / (stats.hits + stats.misses)) : 0
        
        if (hitRate < 0.7 && stats.hits + stats.misses > 100) {
          recommendations.push({
            type: 'cache',
            priority: 'medium',
            issue: `Low cache hit rate (${(hitRate * 100).toFixed(1)}%) for ${cacheType}`,
            recommendation: 'Review cache TTL settings and caching strategy'
          })
        }
        
        if (stats.keys > 10000) {
          recommendations.push({
            type: 'cache',
            priority: 'low',
            issue: `High number of cache keys (${stats.keys}) for ${cacheType}`,
            recommendation: 'Consider reducing cache TTL or implementing cache size limits'
          })
        }
      })
      
      // Query performance recommendations
      this.metrics.queries.forEach(query => {
        if (!query.efficient) {
          recommendations.push({
            type: 'query',
            priority: 'high',
            issue: `Inefficient query: ${query.queryName}`,
            recommendation: `Query examined ${query.totalDocsExamined} docs but returned ${query.totalDocsReturned}. Consider adding appropriate indexes.`
          })
        }
        
        if (query.executionTimeMs > 1000) {
          recommendations.push({
            type: 'query',
            priority: 'high',
            issue: `Slow query: ${query.queryName} (${query.executionTimeMs}ms)`,
            recommendation: 'Optimize query structure and ensure proper indexing'
          })
        }
      })
      
      this.metrics.recommendations = recommendations
      
      // Log recommendations
      if (recommendations.length > 0) {
        logger.warn(`Generated ${recommendations.length} performance recommendations:`)
        recommendations.forEach((rec, index) => {
          logger.warn(`${index + 1}. [${rec.priority.toUpperCase()}] ${rec.issue}`)
          logger.warn(`   Recommendation: ${rec.recommendation}`)
        })
      } else {
        logger.info('No performance issues detected - system is running optimally')
      }
      
    } catch (error) {
      logger.error('Error generating recommendations:', error)
    }
  }

  async optimizeDatabase() {
    try {
      logger.info('Running database optimizations...')
      
      // Re-create indexes if needed
      await dbOptimizer.initializeOptimizations()
      
      // Clear query plan cache to ensure fresh optimization
      const db = mongoose.connection.db
      await db.admin().command({ planCacheClear: 1 })
      
      logger.info('Database optimizations completed')
      
    } catch (error) {
      logger.error('Error running database optimizations:', error)
    }
  }

  async warmCaches() {
    try {
      logger.info('Warming application caches...')
      
      // Get active users for cache warming
      const User = mongoose.model('User')
      const activeUsers = await User.find({ 
        isActive: true,
        lastLoginAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
      }).limit(100)
      
      // Warm dashboard cache
      await cache.warmDashboardCache(activeUsers)
      
      logger.info(`Warmed caches for ${activeUsers.length} active users`)
      
    } catch (error) {
      logger.error('Error warming caches:', error)
    }
  }

  async runFullAnalysis() {
    try {
      logger.info('Starting comprehensive performance analysis...')
      
      await this.initialize()
      
      // Collect all metrics
      await Promise.all([
        this.collectDatabaseMetrics(),
        this.collectCacheMetrics()
      ])
      
      // Generate recommendations
      await this.generateRecommendations()
      
      // Run optimizations if needed
      const highPriorityIssues = this.metrics.recommendations.filter(r => r.priority === 'high')
      if (highPriorityIssues.length > 0) {
        logger.warn(`Found ${highPriorityIssues.length} high priority issues, running optimizations...`)
        await this.optimizeDatabase()
      }
      
      // Warm caches
      await this.warmCaches()
      
      // Generate summary report
      this.generateSummaryReport()
      
      logger.info('Performance analysis completed')
      
    } catch (error) {
      logger.error('Error running performance analysis:', error)
    } finally {
      await mongoose.connection.close()
    }
  }

  generateSummaryReport() {
    const report = {
      timestamp: new Date().toISOString(),
      database: this.metrics.database,
      cache: this.metrics.cache,
      queryPerformance: this.metrics.queries,
      recommendations: this.metrics.recommendations,
      summary: {
        totalRecommendations: this.metrics.recommendations.length,
        highPriorityIssues: this.metrics.recommendations.filter(r => r.priority === 'high').length,
        mediumPriorityIssues: this.metrics.recommendations.filter(r => r.priority === 'medium').length,
        lowPriorityIssues: this.metrics.recommendations.filter(r => r.priority === 'low').length
      }
    }
    
    logger.info('Performance Analysis Summary:', report.summary)
    
    // Save detailed report to file
    const fs = require('fs')
    const path = require('path')
    
    const reportsDir = path.join(__dirname, '../logs/performance')
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true })
    }
    
    const reportFile = path.join(reportsDir, `performance-report-${Date.now()}.json`)
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2))
    
    logger.info(`Detailed performance report saved to: ${reportFile}`)
  }
}

// CLI execution
if (require.main === module) {
  const monitor = new PerformanceMonitor()
  
  monitor.runFullAnalysis()
    .then(() => {
      console.log('Performance monitoring completed successfully')
      process.exit(0)
    })
    .catch(error => {
      console.error('Performance monitoring failed:', error)
      process.exit(1)
    })
}

module.exports = PerformanceMonitor