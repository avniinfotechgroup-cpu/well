const request = require('supertest')
const mongoose = require('mongoose')
const app = require('../../server')
const User = require('../../models/User')
const Well = require('../../models/Well')
const { performance } = require('perf_hooks')

describe('Concurrent User Performance Tests', () => {
  let testUsers = []
  let authTokens = []

  beforeAll(async () => {
    // Connect to test database
    const mongoUri = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/mohua_wells_concurrent_test'
    await mongoose.connect(mongoUri)
    
    // Clean database
    await User.deleteMany({})
    await Well.deleteMany({})
    
    console.log('Setting up concurrent user test data...')
    
    // Create multiple test users for concurrent testing
    const usersToCreate = []
    for (let i = 0; i < 20; i++) {
      usersToCreate.push({
        name: `Concurrent Test User ${i}`,
        email: `concurrent-user-${i}@test.com`,
        password: 'password123',
        role: i < 15 ? 'student' : 'mentor', // 15 students, 5 mentors
        internshipId: `CONC${i.toString().padStart(3, '0')}`,
        institutionId: 'INST001',
        isActive: true
      })
    }
    
    testUsers = await User.insertMany(usersToCreate)
    console.log(`Created ${testUsers.length} test users`)
    
    // Get authentication tokens for all users
    console.log('Getting authentication tokens...')
    const tokenPromises = testUsers.map(async (user, index) => {
      const loginResponse = await request(app)
        .post('/api/auth/login')
        .set('User-Agent', 'Mobile Test Client')
        .send({ 
          email: `concurrent-user-${index}@test.com`, 
          password: 'password123' 
        })
      
      return {
        userId: user._id,
        token: loginResponse.body.data.token,
        role: user.role
      }
    })
    
    authTokens = await Promise.all(tokenPromises)
    console.log(`Got ${authTokens.length} authentication tokens`)
  }, 60000) // 60 second timeout for setup

  afterAll(async () => {
    // Clean up test data
    await User.deleteMany({})
    await Well.deleteMany({})
    await mongoose.connection.close()
  })

  describe('Concurrent Authentication', () => {
    test('should handle multiple simultaneous logins', async () => {
      const startTime = performance.now()
      
      // Simulate 50 concurrent login attempts
      const loginPromises = []
      for (let i = 0; i < 50; i++) {
        const userIndex = i % testUsers.length
        loginPromises.push(
          request(app)
            .post('/api/auth/login')
            .set('User-Agent', 'Mobile Test Client')
            .send({ 
              email: `concurrent-user-${userIndex}@test.com`, 
              password: 'password123' 
            })
        )
      }
      
      const responses = await Promise.all(loginPromises)
      const endTime = performance.now()
      const totalTime = endTime - startTime
      
      console.log(`50 concurrent logins completed in ${totalTime.toFixed(2)}ms`)
      console.log(`Average time per login: ${(totalTime / 50).toFixed(2)}ms`)
      
      // Verify all logins succeeded
      const successfulLogins = responses.filter(res => res.status === 200)
      expect(successfulLogins.length).toBe(50)
      expect(totalTime).toBeLessThan(10000) // Should complete within 10 seconds
    })

    test('should handle rate limiting under load', async () => {
      const startTime = performance.now()
      
      // Simulate rapid login attempts from same IP (should trigger rate limiting)
      const rapidLoginPromises = []
      for (let i = 0; i < 100; i++) {
        rapidLoginPromises.push(
          request(app)
            .post('/api/auth/login')
            .set('User-Agent', 'Mobile Test Client')
            .send({ 
              email: 'concurrent-user-0@test.com', 
              password: 'password123' 
            })
        )
      }
      
      const responses = await Promise.all(rapidLoginPromises)
      const endTime = performance.now()
      const totalTime = endTime - startTime
      
      console.log(`100 rapid logins completed in ${totalTime.toFixed(2)}ms`)
      
      const successfulLogins = responses.filter(res => res.status === 200)
      const rateLimitedLogins = responses.filter(res => res.status === 429)
      
      console.log(`Successful: ${successfulLogins.length}, Rate limited: ${rateLimitedLogins.length}`)
      
      // Should have some rate limiting in effect
      expect(rateLimitedLogins.length).toBeGreaterThan(0)
    })
  })

  describe('Concurrent Well Submissions', () => {
    test('should handle multiple simultaneous well submissions', async () => {
      const startTime = performance.now()
      
      // Get student tokens only
      const studentTokens = authTokens.filter(auth => auth.role === 'student')
      
      // Create well submission promises
      const submissionPromises = studentTokens.map((auth, index) => {
        const wellData = {
          latitude: 28.6139 + (index * 0.01),
          longitude: 77.2090 + (index * 0.01),
          address: `Concurrent Test Address ${index} - Complete address for testing`,
          state: 'Delhi',
          district: 'New Delhi',
          pincode: '110001',
          operationalStatus: 'functional',
          depth: 50 + index,
          waterLevel: 25 + (index % 10),
          wellType: ['bore', 'dug', 'tube', 'artesian'][index % 4],
          primaryUsage: 'domestic',
          ownership: 'private',
          lastMaintenance: new Date('2024-01-01').toISOString(),
          communityNotes: `Concurrent test well ${index}`
        }
        
        return request(app)
          .post('/api/wells')
          .set('Authorization', `Bearer ${auth.token}`)
          .send(wellData)
      })
      
      const responses = await Promise.all(submissionPromises)
      const endTime = performance.now()
      const totalTime = endTime - startTime
      
      console.log(`${studentTokens.length} concurrent well submissions completed in ${totalTime.toFixed(2)}ms`)
      console.log(`Average time per submission: ${(totalTime / studentTokens.length).toFixed(2)}ms`)
      
      const successfulSubmissions = responses.filter(res => res.status === 201)
      const failedSubmissions = responses.filter(res => res.status !== 201)
      
      console.log(`Successful: ${successfulSubmissions.length}, Failed: ${failedSubmissions.length}`)
      
      // Most submissions should succeed (some might fail due to business rules)
      expect(successfulSubmissions.length).toBeGreaterThan(studentTokens.length * 0.8)
      expect(totalTime).toBeLessThan(15000) // Should complete within 15 seconds
    })

    test('should handle concurrent duplicate detection', async () => {
      const startTime = performance.now()
      
      // Submit multiple wells with very similar coordinates (should trigger duplicate detection)
      const studentTokens = authTokens.filter(auth => auth.role === 'student').slice(0, 5)
      
      const duplicateSubmissionPromises = studentTokens.map((auth, index) => {
        const wellData = {
          latitude: 28.6139 + (index * 0.0001), // Very close coordinates
          longitude: 77.2090 + (index * 0.0001),
          address: `Duplicate Test Address ${index} - Complete address for testing`,
          state: 'Delhi',
          district: 'New Delhi',
          pincode: '110001',
          operationalStatus: 'functional',
          depth: 50,
          waterLevel: 25,
          wellType: 'bore',
          primaryUsage: 'domestic',
          ownership: 'private',
          lastMaintenance: new Date('2024-01-01').toISOString(),
          communityNotes: `Duplicate detection test well ${index}`
        }
        
        return request(app)
          .post('/api/wells')
          .set('Authorization', `Bearer ${auth.token}`)
          .send(wellData)
      })
      
      const responses = await Promise.all(duplicateSubmissionPromises)
      const endTime = performance.now()
      const totalTime = endTime - startTime
      
      console.log(`${studentTokens.length} concurrent duplicate detection tests completed in ${totalTime.toFixed(2)}ms`)
      
      const successfulSubmissions = responses.filter(res => res.status === 201)
      const duplicateRejections = responses.filter(res => res.status === 400)
      
      console.log(`Successful: ${successfulSubmissions.length}, Duplicates detected: ${duplicateRejections.length}`)
      
      // Should have detected some duplicates
      expect(duplicateRejections.length).toBeGreaterThan(0)
      expect(totalTime).toBeLessThan(10000) // Should complete within 10 seconds
    })
  })

  describe('Concurrent Dashboard Access', () => {
    test('should handle multiple dashboard requests', async () => {
      const startTime = performance.now()
      
      // Create dashboard access promises for different user types
      const dashboardPromises = []
      
      authTokens.forEach(auth => {
        let endpoint = '/api/dashboard/student'
        if (auth.role === 'mentor') {
          endpoint = '/api/dashboard/mentor'
        }
        
        dashboardPromises.push(
          request(app)
            .get(endpoint)
            .set('Authorization', `Bearer ${auth.token}`)
        )
      })
      
      const responses = await Promise.all(dashboardPromises)
      const endTime = performance.now()
      const totalTime = endTime - startTime
      
      console.log(`${authTokens.length} concurrent dashboard requests completed in ${totalTime.toFixed(2)}ms`)
      console.log(`Average time per request: ${(totalTime / authTokens.length).toFixed(2)}ms`)
      
      const successfulRequests = responses.filter(res => res.status === 200)
      expect(successfulRequests.length).toBe(authTokens.length)
      expect(totalTime).toBeLessThan(8000) // Should complete within 8 seconds
    })

    test('should handle concurrent analytics queries', async () => {
      // First create some test wells for analytics
      const studentToken = authTokens.find(auth => auth.role === 'student').token
      
      // Create a few wells for analytics
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/wells')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            latitude: 28.6139 + (i * 0.1),
            longitude: 77.2090 + (i * 0.1),
            address: `Analytics Test Address ${i} - Complete address for testing`,
            state: 'Delhi',
            district: 'New Delhi',
            pincode: '110001',
            operationalStatus: 'functional',
            depth: 50,
            waterLevel: 25,
            wellType: 'bore',
            primaryUsage: 'domestic',
            ownership: 'private',
            lastMaintenance: new Date('2024-01-01').toISOString(),
            communityNotes: `Analytics test well ${i}`
          })
      }
      
      const startTime = performance.now()
      
      // Simulate multiple concurrent analytics requests
      const analyticsPromises = []
      for (let i = 0; i < 10; i++) {
        analyticsPromises.push(
          request(app)
            .get('/api/dashboard/student')
            .set('Authorization', `Bearer ${studentToken}`)
        )
      }
      
      const responses = await Promise.all(analyticsPromises)
      const endTime = performance.now()
      const totalTime = endTime - startTime
      
      console.log(`10 concurrent analytics requests completed in ${totalTime.toFixed(2)}ms`)
      
      const successfulRequests = responses.filter(res => res.status === 200)
      expect(successfulRequests.length).toBe(10)
      expect(totalTime).toBeLessThan(5000) // Should complete within 5 seconds
    })
  })

  describe('System Resource Usage', () => {
    test('should maintain stable memory usage under load', async () => {
      const initialMemory = process.memoryUsage()
      
      // Simulate sustained load
      const loadPromises = []
      for (let i = 0; i < 100; i++) {
        const auth = authTokens[i % authTokens.length]
        loadPromises.push(
          request(app)
            .get('/api/dashboard/student')
            .set('Authorization', `Bearer ${auth.token}`)
        )
      }
      
      await Promise.all(loadPromises)
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc()
      }
      
      const finalMemory = process.memoryUsage()
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed
      
      console.log(`Memory usage - Initial: ${(initialMemory.heapUsed / 1024 / 1024).toFixed(2)}MB`)
      console.log(`Memory usage - Final: ${(finalMemory.heapUsed / 1024 / 1024).toFixed(2)}MB`)
      console.log(`Memory increase: ${(memoryIncrease / 1024 / 1024).toFixed(2)}MB`)
      
      // Memory increase should be reasonable
      expect(memoryIncrease).toBeLessThan(100 * 1024 * 1024) // Less than 100MB increase
    })
  })
}, 180000) // 3 minute timeout for entire suite