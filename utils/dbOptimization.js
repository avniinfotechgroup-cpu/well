const mongoose = require('mongoose')
const { logger } = require('./logger')

/**
 * Database optimization utilities for MongoDB performance
 */
class DatabaseOptimizer {
  constructor() {
    this.indexCreationPromises = []
  }
  
  /**
   * Create optimized indexes for the Well collection
   */
  async createWellIndexes() {
    try {
      const Well = mongoose.model('Well')
      
      logger.info('Creating optimized indexes for Well collection...')
      
      // Geospatial index (already exists but ensure it's optimized)
      await Well.collection.createIndex(
        { geoLocation: '2dsphere' },
        { 
          name: 'geoLocation_2dsphere',
          background: true 
        }
      )
      
      // Compound index for common queries
      await Well.collection.createIndex(
        { status: 1, createdAt: -1 },
        { 
          name: 'status_createdAt',
          background: true 
        }
      )
      
      // Index for student queries
      await Well.collection.createIndex(
        { studentId: 1, status: 1 },
        { 
          name: 'studentId_status',
          background: true 
        }
      )
      
      // Index for mentor queries
      await Well.collection.createIndex(
        { mentorId: 1, status: 1, createdAt: -1 },
        { 
          name: 'mentorId_status_createdAt',
          background: true 
        }
      )
      
      // Index for analytics queries
      await Well.collection.createIndex(
        { state: 1, district: 1, status: 1 },
        { 
          name: 'location_status',
          background: true 
        }
      )
      
      // Index for well type analytics
      await Well.collection.createIndex(
        { wellType: 1, status: 1, createdAt: -1 },
        { 
          name: 'wellType_status_createdAt',
          background: true 
        }
      )
      
      // Compound geospatial index for filtered location queries
      await Well.collection.createIndex(
        { geoLocation: '2dsphere', status: 1, wellType: 1 },
        { 
          name: 'geoLocation_status_wellType',
          background: true 
        }
      )
      
      logger.info('Well collection indexes created successfully')
      
    } catch (error) {
      logger.error('Error creating Well indexes:', error)
      throw error
    }
  }
  
  /**
   * Create optimized indexes for the User collection
   */
  async createUserIndexes() {
    try {
      const User = mongoose.model('User')
      
      logger.info('Creating optimized indexes for User collection...')
      
      // Email index (unique, already exists but ensure it's optimized)
      await User.collection.createIndex(
        { email: 1 },
        { 
          name: 'email_unique',
          unique: true,
          background: true 
        }
      )
      
      // Role and institution compound index
      await User.collection.createIndex(
        { role: 1, institutionId: 1, isActive: 1 },
        { 
          name: 'role_institution_active',
          background: true 
        }
      )
      
      // Mentor assignment queries
      await User.collection.createIndex(
        { role: 1, assignedStudents: 1 },
        { 
          name: 'role_assignedStudents',
          background: true,
          sparse: true // Only index documents that have assignedStudents field
        }
      )
      
      // Internship ID index for external API integration
      await User.collection.createIndex(
        { internshipId: 1 },
        { 
          name: 'internshipId',
          background: true,
          sparse: true
        }
      )
      
      logger.info('User collection indexes created successfully')
      
    } catch (error) {
      logger.error('Error creating User indexes:', error)
      throw error
    }
  }
  
  /**
   * Create optimized indexes for the Honorarium collection
   */
  async createHonorariumIndexes() {
    try {
      const Honorarium = mongoose.model('Honorarium')
      
      logger.info('Creating optimized indexes for Honorarium collection...')
      
      // User and date compound index for reporting
      await Honorarium.collection.createIndex(
        { userId: 1, createdAt: -1 },
        { 
          name: 'userId_createdAt',
          background: true 
        }
      )
      
      // Well reference index
      await Honorarium.collection.createIndex(
        { wellId: 1 },
        { 
          name: 'wellId',
          background: true,
          sparse: true // Only for student honoraria
        }
      )
      
      // Payment status and type index
      await Honorarium.collection.createIndex(
        { status: 1, type: 1, createdAt: -1 },
        { 
          name: 'status_type_createdAt',
          background: true 
        }
      )
      
      // Institution reporting index
      await Honorarium.collection.createIndex(
        { institutionId: 1, status: 1, createdAt: -1 },
        { 
          name: 'institution_status_createdAt',
          background: true 
        }
      )
      
      logger.info('Honorarium collection indexes created successfully')
      
    } catch (error) {
      logger.error('Error creating Honorarium indexes:', error)
      throw error
    }
  }
  
  /**
   * Analyze query performance and suggest optimizations
   */
  async analyzeQueryPerformance() {
    try {
      const Well = mongoose.model('Well')
      
      logger.info('Analyzing query performance...')
      
      // Test common queries and log their performance
      const queries = [
        {
          name: 'Geospatial near query',
          query: () => Well.find({
            geoLocation: {
              $near: {
                $geometry: { type: 'Point', coordinates: [77.2090, 28.6139] },
                $maxDistance: 10000
              }
            }
          }).limit(10).explain('executionStats')
        },
        {
          name: 'Student wells query',
          query: () => Well.find({ 
            studentId: new mongoose.Types.ObjectId(),
            status: 'approved' 
          }).explain('executionStats')
        },
        {
          name: 'Analytics aggregation',
          query: () => Well.aggregate([
            { $match: { status: 'approved' } },
            { $group: { _id: '$state', count: { $sum: 1 } } }
          ]).explain('executionStats')
        }
      ]
      
      const results = []
      for (const { name, query } of queries) {
        try {
          const startTime = Date.now()
          const explanation = await query()
          const endTime = Date.now()
          
          const stats = explanation.executionStats || explanation[0]?.executionStats
          
          results.push({
            queryName: name,
            executionTimeMs: endTime - startTime,
            totalDocsExamined: stats?.totalDocsExamined || 0,
            totalDocsReturned: stats?.totalDocsReturned || 0,
            indexUsed: stats?.winningPlan?.inputStage?.indexName || 'No index',
            efficient: (stats?.totalDocsExamined || 0) <= (stats?.totalDocsReturned || 0) * 2
          })
        } catch (error) {
          logger.error(`Error analyzing query ${name}:`, error)
        }
      }
      
      // Log performance analysis
      results.forEach(result => {
        logger.info(`Query Analysis - ${result.queryName}:`, {
          executionTime: `${result.executionTimeMs}ms`,
          docsExamined: result.totalDocsExamined,
          docsReturned: result.totalDocsReturned,
          indexUsed: result.indexUsed,
          efficient: result.efficient ? 'Yes' : 'No'
        })
      })
      
      return results
      
    } catch (error) {
      logger.error('Error analyzing query performance:', error)
      throw error
    }
  }
  
  /**
   * Optimize MongoDB connection settings
   */
  static getOptimizedConnectionOptions() {
    return {
      // Connection pool settings
      maxPoolSize: 10, // Maximum number of connections
      minPoolSize: 2,  // Minimum number of connections
      maxIdleTimeMS: 30000, // Close connections after 30 seconds of inactivity
      
      // Server selection and monitoring
      serverSelectionTimeoutMS: 5000, // How long to try selecting a server
      heartbeatFrequencyMS: 10000, // How often to check server status
      
      // Socket settings
      socketTimeoutMS: 45000, // How long to wait for a response
      connectTimeoutMS: 10000, // How long to wait for initial connection
      
      // Write concern for performance
      w: 'majority', // Wait for majority of replica set members
      wtimeoutMS: 5000, // Timeout for write concern
      
      // Read preference
      readPreference: 'primaryPreferred', // Prefer primary but allow secondary reads
      
      // Compression
      compressors: ['zlib'], // Enable compression for network traffic
      
      // Buffer settings
      bufferMaxEntries: 0, // Disable mongoose buffering
      bufferCommands: false, // Disable mongoose buffering
      
      // Additional optimizations
      useNewUrlParser: true,
      useUnifiedTopology: true
    }
  }
  
  /**
   * Monitor database performance metrics
   */
  async getPerformanceMetrics() {
    try {
      const db = mongoose.connection.db
      
      // Get database statistics
      const dbStats = await db.stats()
      
      // Get collection statistics
      const collections = ['users', 'wells', 'honoraria']
      const collectionStats = {}
      
      for (const collectionName of collections) {
        try {
          const stats = await db.collection(collectionName).stats()
          collectionStats[collectionName] = {
            count: stats.count,
            size: stats.size,
            avgObjSize: stats.avgObjSize,
            indexSizes: stats.indexSizes,
            totalIndexSize: stats.totalIndexSize
          }
        } catch (error) {
          logger.warn(`Could not get stats for collection ${collectionName}:`, error.message)
        }
      }
      
      // Get current operations
      const currentOps = await db.admin().currentOp()
      const activeOps = currentOps.inprog.filter(op => op.active && op.secs_running > 1)
      
      return {
        database: {
          collections: dbStats.collections,
          objects: dbStats.objects,
          dataSize: dbStats.dataSize,
          indexSize: dbStats.indexSize,
          storageSize: dbStats.storageSize
        },
        collections: collectionStats,
        activeOperations: activeOps.length,
        slowOperations: activeOps.filter(op => op.secs_running > 5).length
      }
      
    } catch (error) {
      logger.error('Error getting performance metrics:', error)
      return null
    }
  }
  
  /**
   * Initialize all database optimizations
   */
  async initializeOptimizations() {
    try {
      logger.info('Initializing database optimizations...')
      
      // Create all indexes in parallel
      await Promise.all([
        this.createWellIndexes(),
        this.createUserIndexes(),
        this.createHonorariumIndexes()
      ])
      
      // Analyze initial performance
      await this.analyzeQueryPerformance()
      
      logger.info('Database optimizations initialized successfully')
      
    } catch (error) {
      logger.error('Error initializing database optimizations:', error)
      throw error
    }
  }
}

// Create singleton instance
const dbOptimizer = new DatabaseOptimizer()

module.exports = {
  dbOptimizer,
  DatabaseOptimizer
}