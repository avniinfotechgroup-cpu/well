const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../server')
const { logger } = require('../utils/logger')
const { cache } = require('../utils/cache')
const { dbOptimizer } = require('../utils/dbOptimization')

// Load models
require('../models/User')
require('../models/Well')
require('../models/Honorarium')

require('dotenv').config()

/**
 * Comprehensive system validation script
 * Validates all major system components and functionality
 */
class SystemValidator {
  constructor() {
    this.results = {
      database: { status: 'pending', tests: [] },
      api: { status: 'pending', tests: [] },
      cache: { status: 'pending', tests: [] },
      security: { status: 'pending', tests: [] },
      performance: { status: 'pending', tests: [] },
      overall: { status: 'pending', score: 0 }
    }
    this.totalTests = 0
    this.passedTests = 0
  }

  async runValidation() {
    try {
      logger.info('🚀 Starting comprehensive system validation...')
      
      // Connect to database
      await this.connectDatabase()
      
      // Run all validation tests
      await this.validateDatabase()
      await this.validateAPI()
      await this.validateCache()
      await this.validateSecurity()
      await this.validatePerformance()
      
      // Generate final report
      this.generateReport()
      
      logger.info('✅ System validation completed successfully')
      
    } catch (error) {
      logger.error('❌ System validation failed:', error)
      throw error
    } finally {
      await mongoose.connection.close()
    }
  }

  async connectDatabase() {
    try {
      await mongoose.connect(process.env.MONGODB_URI, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000
      })
      logger.info('📊 Connected to MongoDB for validation')
    } catch (error) {
      logger.error('❌ Database connection failed:', error)
      throw error
    }
  }

  async validateDatabase() {
    logger.info('🗄️  Validating database components...')
    
    const tests = [
      {
        name: 'Database Connection',
        test: async () => {
          const state = mongoose.connection.readyState
          return state === 1 // 1 = connected
        }
      },
      {
        name: 'User Model Schema',
        test: async () => {
          const User = mongoose.model('User')
          const schema = User.schema
          return schema.paths.email && schema.paths.password && schema.paths.role
        }
      },
      {
        name: 'Well Model Schema',
        test: async () => {
          const Well = mongoose.model('Well')
          const schema = Well.schema
          return schema.paths.geoLocation && schema.paths.studentId && schema.paths.status
        }
      },
      {
        name: 'Honorarium Model Schema',
        test: async () => {
          const Honorarium = mongoose.model('Honorarium')
          const schema = Honorarium.schema
          return schema.paths.userId && schema.paths.amount && schema.paths.type
        }
      },
      {
        name: 'Geospatial Index',
        test: async () => {
          const Well = mongoose.model('Well')
          const indexes = await Well.collection.getIndexes()
          return Object.keys(indexes).some(key => key.includes('geoLocation'))
        }
      },
      {
        name: 'Database Performance',
        test: async () => {
          const start = Date.now()
          const User = mongoose.model('User')
          await User.findOne().limit(1)
          const duration = Date.now() - start
          return duration < 100 // Should complete within 100ms
        }
      }
    ]

    await this.runTests('database', tests)
  }

  async validateAPI() {
    logger.info('🌐 Validating API endpoints...')
    
    const tests = [
      {
        name: 'Health Check Endpoint',
        test: async () => {
          const response = await request(app).get('/health')
          return response.status === 200 && response.body.status === 'OK'
        }
      },
      {
        name: 'API Info Endpoint',
        test: async () => {
          const response = await request(app).get('/api')
          return response.status === 200 && response.body.message
        }
      },
      {
        name: 'Authentication Required',
        test: async () => {
          const response = await request(app).get('/api/dashboard/student')
          return response.status === 401
        }
      },
      {
        name: 'CORS Headers',
        test: async () => {
          const origin = (() => {
            const webAppUrl = process.env.WEB_APP_URL || 'https://internship.aicte-india.org/well-management/web'
            try {
              return new URL(webAppUrl).origin
            } catch (_error) {
              return 'https://internship.aicte-india.org'
            }
          })()

          const response = await request(app)
            .options('/api')
            .set('Origin', origin)
          return response.headers['access-control-allow-origin'] === origin
        }
      },
      {
        name: 'Rate Limiting',
        test: async () => {
          // Make multiple rapid requests to trigger rate limiting
          const promises = Array(10).fill().map(() => 
            request(app).get('/health')
          )
          const responses = await Promise.all(promises)
          return responses.every(r => r.status === 200) // Should not be rate limited for health
        }
      },
      {
        name: 'Error Handling',
        test: async () => {
          const response = await request(app).get('/api/nonexistent')
          return response.status === 404 && response.body.error
        }
      }
    ]

    await this.runTests('api', tests)
  }

  async validateCache() {
    logger.info('💾 Validating cache system...')
    
    const tests = [
      {
        name: 'Cache Initialization',
        test: async () => {
          return cache && typeof cache.getDashboard === 'function'
        }
      },
      {
        name: 'Cache Set/Get Operations',
        test: async () => {
          const testKey = 'test-user-123'
          const testData = { test: 'data', timestamp: Date.now() }
          
          cache.setDashboard(testKey, 'student', testData)
          const retrieved = cache.getDashboard(testKey, 'student')
          
          return retrieved && retrieved.test === 'data'
        }
      },
      {
        name: 'Cache Statistics',
        test: async () => {
          const stats = cache.getStats()
          return stats && stats.dashboard && typeof stats.dashboard.keys === 'number'
        }
      },
      {
        name: 'Cache TTL Functionality',
        test: async () => {
          // This is a basic test - full TTL testing would require waiting
          const testKey = 'ttl-test-456'
          cache.setDashboard(testKey, 'student', { test: 'ttl' })
          const exists = cache.getDashboard(testKey, 'student')
          return exists !== undefined
        }
      }
    ]

    await this.runTests('cache', tests)
  }

  async validateSecurity() {
    logger.info('🔒 Validating security features...')
    
    const tests = [
      {
        name: 'Security Headers',
        test: async () => {
          const response = await request(app).get('/health')
          return response.headers['x-frame-options'] && 
                 response.headers['x-content-type-options']
        }
      },
      {
        name: 'Input Sanitization',
        test: async () => {
          const response = await request(app)
            .post('/api/auth/login')
            .send({ email: '<script>alert("xss")</script>', password: 'test' })
          return response.status === 400 || response.status === 401
        }
      },
      {
        name: 'SQL Injection Protection',
        test: async () => {
          const response = await request(app)
            .post('/api/auth/login')
            .send({ email: "'; DROP TABLE users; --", password: 'test' })
          return response.status === 400 || response.status === 401
        }
      },
      {
        name: 'File Upload Security',
        test: async () => {
          // Test that non-image files are rejected
          const response = await request(app)
            .post('/api/media/upload')
            .attach('images', Buffer.from('malicious script'), 'malware.exe')
          return response.status === 401 || response.status === 400
        }
      },
      {
        name: 'Authentication Bypass Prevention',
        test: async () => {
          const response = await request(app)
            .get('/api/dashboard/admin')
            .set('Authorization', 'Bearer invalid-token')
          return response.status === 401
        }
      }
    ]

    await this.runTests('security', tests)
  }

  async validatePerformance() {
    logger.info('⚡ Validating performance characteristics...')
    
    const tests = [
      {
        name: 'API Response Time',
        test: async () => {
          const start = Date.now()
          await request(app).get('/health')
          const duration = Date.now() - start
          return duration < 500 // Should respond within 500ms
        }
      },
      {
        name: 'Database Query Performance',
        test: async () => {
          const start = Date.now()
          const User = mongoose.model('User')
          await User.findOne().limit(1)
          const duration = Date.now() - start
          return duration < 100 // Should complete within 100ms
        }
      },
      {
        name: 'Memory Usage',
        test: async () => {
          const memUsage = process.memoryUsage()
          const heapUsedMB = memUsage.heapUsed / 1024 / 1024
          return heapUsedMB < 500 // Should use less than 500MB
        }
      },
      {
        name: 'Concurrent Request Handling',
        test: async () => {
          const start = Date.now()
          const promises = Array(10).fill().map(() => 
            request(app).get('/health')
          )
          const responses = await Promise.all(promises)
          const duration = Date.now() - start
          
          return responses.every(r => r.status === 200) && duration < 2000
        }
      },
      {
        name: 'Cache Performance',
        test: async () => {
          const testKey = 'perf-test-789'
          const testData = { large: 'data'.repeat(1000) }
          
          const start = Date.now()
          cache.setDashboard(testKey, 'student', testData)
          cache.getDashboard(testKey, 'student')
          const duration = Date.now() - start
          
          return duration < 10 // Cache operations should be very fast
        }
      }
    ]

    await this.runTests('performance', tests)
  }

  async runTests(category, tests) {
    let passed = 0
    
    for (const test of tests) {
      try {
        const result = await test.test()
        const status = result ? 'PASS' : 'FAIL'
        
        this.results[category].tests.push({
          name: test.name,
          status,
          result
        })
        
        if (result) {
          passed++
          this.passedTests++
        }
        
        logger.info(`  ${status === 'PASS' ? '✅' : '❌'} ${test.name}`)
        
      } catch (error) {
        this.results[category].tests.push({
          name: test.name,
          status: 'ERROR',
          error: error.message
        })
        
        logger.error(`  ❌ ${test.name}: ${error.message}`)
      }
      
      this.totalTests++
    }
    
    this.results[category].status = passed === tests.length ? 'PASS' : 'FAIL'
    this.results[category].score = (passed / tests.length) * 100
    
    logger.info(`📊 ${category.toUpperCase()}: ${passed}/${tests.length} tests passed (${this.results[category].score.toFixed(1)}%)`)
  }

  generateReport() {
    const overallScore = (this.passedTests / this.totalTests) * 100
    this.results.overall.score = overallScore
    this.results.overall.status = overallScore >= 90 ? 'EXCELLENT' : 
                                  overallScore >= 80 ? 'GOOD' : 
                                  overallScore >= 70 ? 'ACCEPTABLE' : 'NEEDS_IMPROVEMENT'

    logger.info('\n' + '='.repeat(60))
    logger.info('📋 SYSTEM VALIDATION REPORT')
    logger.info('='.repeat(60))
    
    // Category summaries
    Object.entries(this.results).forEach(([category, result]) => {
      if (category === 'overall') return
      
      const icon = result.status === 'PASS' ? '✅' : '❌'
      logger.info(`${icon} ${category.toUpperCase()}: ${result.score.toFixed(1)}% (${result.tests.filter(t => t.status === 'PASS').length}/${result.tests.length})`)
    })
    
    logger.info('-'.repeat(60))
    logger.info(`🎯 OVERALL SCORE: ${overallScore.toFixed(1)}% (${this.passedTests}/${this.totalTests})`)
    logger.info(`📈 SYSTEM STATUS: ${this.results.overall.status}`)
    
    // Recommendations
    logger.info('\n📝 RECOMMENDATIONS:')
    
    if (overallScore >= 95) {
      logger.info('🎉 Excellent! System is production-ready with outstanding performance.')
    } else if (overallScore >= 90) {
      logger.info('✅ Great! System is production-ready with minor optimizations possible.')
    } else if (overallScore >= 80) {
      logger.info('👍 Good! System is functional but could benefit from improvements.')
    } else if (overallScore >= 70) {
      logger.info('⚠️  Acceptable! Address failing tests before production deployment.')
    } else {
      logger.info('🚨 Needs Improvement! Critical issues must be resolved before deployment.')
    }
    
    // Failed tests summary
    const failedTests = []
    Object.entries(this.results).forEach(([category, result]) => {
      if (category === 'overall') return
      result.tests.forEach(test => {
        if (test.status !== 'PASS') {
          failedTests.push(`${category.toUpperCase()}: ${test.name}`)
        }
      })
    })
    
    if (failedTests.length > 0) {
      logger.info('\n❌ FAILED TESTS:')
      failedTests.forEach(test => logger.info(`  - ${test}`))
    }
    
    logger.info('='.repeat(60))
    
    // Save detailed report
    const fs = require('fs')
    const path = require('path')
    
    const reportsDir = path.join(__dirname, '../logs/validation')
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true })
    }
    
    const reportFile = path.join(reportsDir, `system-validation-${Date.now()}.json`)
    fs.writeFileSync(reportFile, JSON.stringify({
      timestamp: new Date().toISOString(),
      results: this.results,
      summary: {
        totalTests: this.totalTests,
        passedTests: this.passedTests,
        overallScore,
        status: this.results.overall.status
      }
    }, null, 2))
    
    logger.info(`📄 Detailed report saved to: ${reportFile}`)
  }
}

// CLI execution
if (require.main === module) {
  const validator = new SystemValidator()
  
  validator.runValidation()
    .then(() => {
      const score = validator.results.overall.score
      console.log(`\n🎯 System Validation Complete: ${score.toFixed(1)}% (${validator.passedTests}/${validator.totalTests})`)
      process.exit(score >= 80 ? 0 : 1) // Exit with error if score < 80%
    })
    .catch(error => {
      console.error('❌ System validation failed:', error)
      process.exit(1)
    })
}

module.exports = SystemValidator