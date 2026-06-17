const mongoose = require('mongoose')
const Well = require('../../models/Well')
const User = require('../../models/User')
const { performance } = require('perf_hooks')

describe('Geospatial Query Performance Tests', () => {
  let testUsers = []
  let testWells = []

  beforeAll(async () => {
    // Connect to test database
    const mongoUri = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/mohua_wells_performance_test'
    await mongoose.connect(mongoUri)
    
    // Clean database
    await Well.deleteMany({})
    await User.deleteMany({})
    
    console.log('Setting up performance test data...')
    
    // Create test users
    const studentUser = await User.create({
      name: 'Performance Test Student',
      email: 'perf-student@test.com',
      password: 'password123',
      role: 'student',
      internshipId: 'PERF001',
      institutionId: 'INST001',
      isActive: true
    })
    
    const mentorUser = await User.create({
      name: 'Performance Test Mentor',
      email: 'perf-mentor@test.com',
      password: 'password123',
      role: 'mentor',
      internshipId: 'PERF002',
      institutionId: 'INST001',
      isActive: true
    })
    
    testUsers = [studentUser, mentorUser]
    
    // Create large dataset of wells across India for performance testing
    const wellsToCreate = []
    const indiaCoordinates = [
      // Major cities across India
      { lat: 28.6139, lng: 77.2090, city: 'Delhi' },
      { lat: 19.0760, lng: 72.8777, city: 'Mumbai' },
      { lat: 13.0827, lng: 80.2707, city: 'Chennai' },
      { lat: 22.5726, lng: 88.3639, city: 'Kolkata' },
      { lat: 12.9716, lng: 77.5946, city: 'Bangalore' },
      { lat: 17.3850, lng: 78.4867, city: 'Hyderabad' },
      { lat: 23.0225, lng: 72.5714, city: 'Ahmedabad' },
      { lat: 18.5204, lng: 73.8567, city: 'Pune' },
      { lat: 26.9124, lng: 75.7873, city: 'Jaipur' },
      { lat: 21.1458, lng: 79.0882, city: 'Nagpur' }
    ]
    
    // Create 1000 wells distributed across these cities
    for (let i = 0; i < 1000; i++) {
      const baseLocation = indiaCoordinates[i % indiaCoordinates.length]
      // Add random offset within ~10km radius
      const latOffset = (Math.random() - 0.5) * 0.1
      const lngOffset = (Math.random() - 0.5) * 0.1
      
      wellsToCreate.push({
        studentId: studentUser._id,
        mentorId: mentorUser._id,
        geoLocation: {
          type: 'Point',
          coordinates: [baseLocation.lng + lngOffset, baseLocation.lat + latOffset]
        },
        address: `Performance Test Address ${i}, ${baseLocation.city}`,
        state: 'Test State',
        district: 'Test District',
        pincode: '110001',
        operationalStatus: 'functional',
        depth: 30 + (i % 50),
        waterLevel: 15 + (i % 20),
        wellType: ['bore', 'dug', 'tube', 'artesian'][i % 4],
        primaryUsage: ['domestic', 'irrigation', 'industrial', 'commercial'][i % 4],
        ownership: ['private', 'community', 'government'][i % 3],
        lastMaintenance: new Date(2024, 0, 1 + (i % 365)),
        images: ['test1.jpg', 'test2.jpg', 'test3.jpg', 'test4.jpg'],
        reelUrl: 'test-reel.mp4',
        status: ['pending', 'approved', 'rejected'][i % 3],
        communityNotes: `Performance test well ${i}`,
        createdAt: new Date(2024, 0, 1 + (i % 365))
      })
    }
    
    // Batch insert for better performance
    console.log('Inserting 1000 test wells...')
    testWells = await Well.insertMany(wellsToCreate)
    console.log(`Created ${testWells.length} test wells`)
    
    // Ensure geospatial index exists
    await Well.collection.createIndex({ geoLocation: '2dsphere' })
    console.log('Geospatial index created')
  }, 60000) // 60 second timeout for setup

  afterAll(async () => {
    // Clean up test data
    await Well.deleteMany({})
    await User.deleteMany({})
    await mongoose.connection.close()
  })

  describe('Geospatial Query Performance', () => {
    test('should perform $near queries efficiently', async () => {
      const startTime = performance.now()
      
      // Query wells within 10km of Delhi center
      const nearWells = await Well.find({
        geoLocation: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [77.2090, 28.6139] // Delhi coordinates
            },
            $maxDistance: 10000 // 10km in meters
          }
        }
      }).limit(50)
      
      const endTime = performance.now()
      const queryTime = endTime - startTime
      
      console.log(`$near query took ${queryTime.toFixed(2)}ms`)
      console.log(`Found ${nearWells.length} wells within 10km of Delhi`)
      
      expect(nearWells.length).toBeGreaterThan(0)
      expect(queryTime).toBeLessThan(1000) // Should complete within 1 second
    })

    test('should perform $geoWithin queries efficiently', async () => {
      const startTime = performance.now()
      
      // Query wells within a bounding box around Mumbai
      const withinWells = await Well.find({
        geoLocation: {
          $geoWithin: {
            $box: [
              [72.7777, 18.9760], // Southwest corner
              [72.9777, 19.1760]  // Northeast corner
            ]
          }
        }
      })
      
      const endTime = performance.now()
      const queryTime = endTime - startTime
      
      console.log(`$geoWithin query took ${queryTime.toFixed(2)}ms`)
      console.log(`Found ${withinWells.length} wells in Mumbai bounding box`)
      
      expect(queryTime).toBeLessThan(1000) // Should complete within 1 second
    })

    test('should perform aggregation with geospatial grouping efficiently', async () => {
      const startTime = performance.now()
      
      // Aggregate wells by approximate location (rounded coordinates)
      const aggregation = await Well.aggregate([
        {
          $addFields: {
            roundedLat: { $round: [{ $arrayElemAt: ['$geoLocation.coordinates', 1] }, 1] },
            roundedLng: { $round: [{ $arrayElemAt: ['$geoLocation.coordinates', 0] }, 1] }
          }
        },
        {
          $group: {
            _id: {
              lat: '$roundedLat',
              lng: '$roundedLng'
            },
            count: { $sum: 1 },
            avgDepth: { $avg: '$depth' },
            wellTypes: { $addToSet: '$wellType' }
          }
        },
        {
          $sort: { count: -1 }
        },
        {
          $limit: 20
        }
      ])
      
      const endTime = performance.now()
      const queryTime = endTime - startTime
      
      console.log(`Geospatial aggregation took ${queryTime.toFixed(2)}ms`)
      console.log(`Found ${aggregation.length} location clusters`)
      
      expect(aggregation.length).toBeGreaterThan(0)
      expect(queryTime).toBeLessThan(2000) // Should complete within 2 seconds
    })

    test('should perform duplicate detection queries efficiently', async () => {
      const startTime = performance.now()
      
      // Test duplicate detection for multiple coordinates
      const testCoordinates = [
        [77.2090, 28.6139], // Delhi
        [72.8777, 19.0760], // Mumbai
        [80.2707, 13.0827]  // Chennai
      ]
      
      const duplicateChecks = await Promise.all(
        testCoordinates.map(coords => 
          Well.find({
            geoLocation: {
              $near: {
                $geometry: {
                  type: 'Point',
                  coordinates: coords
                },
                $maxDistance: 50 // 50 meter radius for duplicate detection
              }
            }
          }).limit(10)
        )
      )
      
      const endTime = performance.now()
      const queryTime = endTime - startTime
      
      console.log(`Duplicate detection queries took ${queryTime.toFixed(2)}ms`)
      console.log(`Checked ${testCoordinates.length} locations for duplicates`)
      
      expect(queryTime).toBeLessThan(500) // Should complete within 500ms
    })
  })

  describe('Database Index Performance', () => {
    test('should use geospatial index for queries', async () => {
      // Explain query to verify index usage
      const explainResult = await Well.find({
        geoLocation: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [77.2090, 28.6139]
            },
            $maxDistance: 5000
          }
        }
      }).explain('executionStats')
      
      console.log('Query execution stats:', {
        totalDocsExamined: explainResult.executionStats.totalDocsExamined,
        totalDocsReturned: explainResult.executionStats.totalDocsReturned,
        executionTimeMillis: explainResult.executionStats.executionTimeMillis,
        indexesUsed: explainResult.executionStats.winningPlan?.inputStage?.indexName || 
                    explainResult.executionStats.winningPlan?.indexName || 'No index'
      })
      
      // Verify that geospatial index is being used
      const indexUsed = explainResult.executionStats.winningPlan?.inputStage?.indexName || 
                       explainResult.executionStats.winningPlan?.indexName || 'none'
      expect(indexUsed).toContain('geoLocation')
    })

    test('should perform compound index queries efficiently', async () => {
      const startTime = performance.now()
      
      // Query with both geospatial and status filters
      const results = await Well.find({
        geoLocation: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [77.2090, 28.6139]
            },
            $maxDistance: 20000
          }
        },
        status: 'approved',
        wellType: 'bore'
      }).limit(20)
      
      const endTime = performance.now()
      const queryTime = endTime - startTime
      
      console.log(`Compound query took ${queryTime.toFixed(2)}ms`)
      console.log(`Found ${results.length} approved bore wells near Delhi`)
      
      expect(queryTime).toBeLessThan(1000) // Should complete within 1 second
    })
  })

  describe('Memory and Resource Usage', () => {
    test('should handle large result sets efficiently', async () => {
      const startTime = performance.now()
      const initialMemory = process.memoryUsage()
      
      // Query that could return many results
      const cursor = Well.find({
        wellType: 'bore'
      }).cursor()
      
      let count = 0
      for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
        count++
        // Process document without storing in memory
      }
      
      const endTime = performance.now()
      const finalMemory = process.memoryUsage()
      const queryTime = endTime - startTime
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed
      
      console.log(`Cursor query processed ${count} documents in ${queryTime.toFixed(2)}ms`)
      console.log(`Memory increase: ${(memoryIncrease / 1024 / 1024).toFixed(2)}MB`)
      
      expect(count).toBeGreaterThan(0)
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024) // Less than 50MB increase
    })
  })
}, 120000) // 2 minute timeout for entire suite