const NodeCache = require('node-cache')
const { logger } = require('./logger')

/**
 * In-memory cache utility for performance optimization
 * Uses node-cache for simple in-memory caching with TTL support
 */
class CacheManager {
  constructor() {
    // Dashboard cache - 5 minute TTL
    this.dashboardCache = new NodeCache({ 
      stdTTL: 300, // 5 minutes
      checkperiod: 60, // Check for expired keys every minute
      useClones: false // Don't clone objects for better performance
    })
    
    // Analytics cache - 10 minute TTL
    this.analyticsCache = new NodeCache({ 
      stdTTL: 600, // 10 minutes
      checkperiod: 120, // Check for expired keys every 2 minutes
      useClones: false
    })
    
    // Geospatial query cache - 15 minute TTL
    this.geoCache = new NodeCache({ 
      stdTTL: 900, // 15 minutes
      checkperiod: 180, // Check for expired keys every 3 minutes
      useClones: false
    })
    
    // User session cache - 1 hour TTL
    this.sessionCache = new NodeCache({ 
      stdTTL: 3600, // 1 hour
      checkperiod: 300, // Check for expired keys every 5 minutes
      useClones: false
    })
    
    this.setupEventListeners()
  }
  
  setupEventListeners() {
    // Log cache events for monitoring
    [this.dashboardCache, this.analyticsCache, this.geoCache, this.sessionCache].forEach(cache => {
      cache.on('set', (key, value) => {
        logger.debug(`Cache SET: ${key}`)
      })
      
      cache.on('del', (key, value) => {
        logger.debug(`Cache DEL: ${key}`)
      })
      
      cache.on('expired', (key, value) => {
        logger.debug(`Cache EXPIRED: ${key}`)
      })
    })
  }
  
  /**
   * Dashboard caching methods
   */
  getDashboard(userId, role) {
    const key = `dashboard:${role}:${userId}`
    return this.dashboardCache.get(key)
  }
  
  setDashboard(userId, role, data) {
    const key = `dashboard:${role}:${userId}`
    return this.dashboardCache.set(key, data)
  }
  
  invalidateDashboard(userId, role) {
    const key = `dashboard:${role}:${userId}`
    return this.dashboardCache.del(key)
  }
  
  /**
   * Analytics caching methods
   */
  getAnalytics(type, filters = {}) {
    const key = `analytics:${type}:${JSON.stringify(filters)}`
    return this.analyticsCache.get(key)
  }
  
  setAnalytics(type, filters = {}, data) {
    const key = `analytics:${type}:${JSON.stringify(filters)}`
    return this.analyticsCache.set(key, data)
  }
  
  invalidateAnalytics(type) {
    const keys = this.analyticsCache.keys().filter(key => key.startsWith(`analytics:${type}`))
    return this.analyticsCache.del(keys)
  }
  
  /**
   * Geospatial query caching methods
   */
  getGeoQuery(queryType, coordinates, radius, filters = {}) {
    const key = `geo:${queryType}:${coordinates.join(',')}:${radius}:${JSON.stringify(filters)}`
    return this.geoCache.get(key)
  }
  
  setGeoQuery(queryType, coordinates, radius, filters = {}, data) {
    const key = `geo:${queryType}:${coordinates.join(',')}:${radius}:${JSON.stringify(filters)}`
    return this.geoCache.set(key, data)
  }
  
  invalidateGeoQueries() {
    return this.geoCache.flushAll()
  }
  
  /**
   * User session caching methods
   */
  getUser(userId) {
    const key = `user:${userId}`
    return this.sessionCache.get(key)
  }
  
  setUser(userId, userData) {
    const key = `user:${userId}`
    return this.sessionCache.set(key, userData)
  }
  
  invalidateUser(userId) {
    const key = `user:${userId}`
    return this.sessionCache.del(key)
  }
  
  /**
   * Cache statistics and monitoring
   */
  getStats() {
    return {
      dashboard: this.dashboardCache.getStats(),
      analytics: this.analyticsCache.getStats(),
      geo: this.geoCache.getStats(),
      session: this.sessionCache.getStats()
    }
  }
  
  /**
   * Clear all caches
   */
  clearAll() {
    this.dashboardCache.flushAll()
    this.analyticsCache.flushAll()
    this.geoCache.flushAll()
    this.sessionCache.flushAll()
    logger.info('All caches cleared')
  }
  
  /**
   * Cache warming utilities
   */
  async warmDashboardCache(users) {
    logger.info('Warming dashboard cache...')
    
    for (const user of users) {
      try {
        // This would typically call the actual dashboard service
        // For now, we'll just set placeholder data
        const dashboardData = {
          userId: user._id,
          role: user.role,
          lastUpdated: new Date(),
          // Add actual dashboard data here
        }
        
        this.setDashboard(user._id, user.role, dashboardData)
      } catch (error) {
        logger.error(`Failed to warm cache for user ${user._id}:`, error)
      }
    }
    
    logger.info(`Dashboard cache warmed for ${users.length} users`)
  }
  
  /**
   * Cache middleware for Express routes
   */
  middleware(cacheType, ttl = 300) {
    return (req, res, next) => {
      // Generate cache key based on route and user
      const key = `${cacheType}:${req.originalUrl}:${req.user?._id || 'anonymous'}`
      
      // Try to get from cache
      const cachedData = this.getCache(cacheType, key)
      if (cachedData) {
        logger.debug(`Cache HIT: ${key}`)
        return res.json(cachedData)
      }
      
      // Cache miss - continue to route handler
      logger.debug(`Cache MISS: ${key}`)
      
      // Override res.json to cache the response
      const originalJson = res.json
      res.json = (data) => {
        // Cache successful responses only
        if (res.statusCode === 200) {
          this.setCache(cacheType, key, data, ttl)
        }
        return originalJson.call(res, data)
      }
      
      next()
    }
  }
  
  getCache(type, key) {
    switch (type) {
      case 'dashboard':
        return this.dashboardCache.get(key)
      case 'analytics':
        return this.analyticsCache.get(key)
      case 'geo':
        return this.geoCache.get(key)
      default:
        return null
    }
  }
  
  setCache(type, key, data, ttl) {
    switch (type) {
      case 'dashboard':
        return this.dashboardCache.set(key, data, ttl)
      case 'analytics':
        return this.analyticsCache.set(key, data, ttl)
      case 'geo':
        return this.geoCache.set(key, data, ttl)
      default:
        return false
    }
  }
}

// Create singleton instance
const cacheManager = new CacheManager()

module.exports = {
  cache: cacheManager,
  CacheManager
}