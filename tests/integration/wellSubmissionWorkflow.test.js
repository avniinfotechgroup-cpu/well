const request = require('supertest')
const mongoose = require('mongoose')
const app = require('../../server')
const User = require('../../models/User')
const Well = require('../../models/Well')
const Honorarium = require('../../models/Honorarium')

// Suppress console logs during testing
console.log = jest.fn()
console.error = jest.fn()

describe('Well Submission Workflow Integration Tests', () => {
  let studentToken, mentorToken, adminToken
  let studentUser, mentorUser, adminUser
  let testWellId

  beforeAll(async () => {
    // Connect to test database
    const mongoUri = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/mohua_wells_test'
    await mongoose.connect(mongoUri)
  })

  beforeEach(async () => {
    // Clean database
    await User.deleteMany({})
    await Well.deleteMany({})
    await Honorarium.deleteMany({})

    // Create test users
    studentUser = await User.create({
      name: 'Test Student',
      email: 'student@test.com',
      password: 'password123',
      role: 'student',
      internshipId: 'INT001',
      institutionId: 'INST001',
      mentorId: null,
      isActive: true
    })

    mentorUser = await User.create({
      name: 'Test Mentor',
      email: 'mentor@test.com',
      password: 'password123',
      role: 'mentor',
      internshipId: 'MEN001',
      institutionId: 'INST001',
      isActive: true
    })

    adminUser = await User.create({
      name: 'Test Admin',
      email: 'admin@test.com',
      password: 'password123',
      role: 'admin',
      institutionId: 'INST001',
      isActive: true
    })

    // Assign mentor to student
    studentUser.mentorId = mentorUser._id
    await studentUser.save()

    // Get authentication tokens
    const studentLogin = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Mobile Test Client')
      .send({ email: 'student@test.com', password: 'password123' })
    studentToken = studentLogin.body.data.token

    const mentorLogin = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Mobile Test Client')
      .send({ email: 'mentor@test.com', password: 'password123' })
    mentorToken = mentorLogin.body.data.token

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Mobile Test Client')
      .send({ email: 'admin@test.com', password: 'password123' })
    adminToken = adminLogin.body.data.token
  })

  afterAll(async () => {
    // Clean up test data
    await User.deleteMany({})
    await Well.deleteMany({})
    await Honorarium.deleteMany({})
    await mongoose.connection.close()
  })

  describe('Complete Well Submission Workflow', () => {
    test('should complete full well submission and approval workflow', async () => {
      // Step 1: Student submits a well
      const wellData = {
        latitude: 28.6139,
        longitude: 77.2090,
        address: 'Test Address, New Delhi, India - Complete address for testing',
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
        riskIndicators: ['pollution', 'encroachment'],
        communityNotes: 'Test community notes for integration testing'
      }

      const wellResponse = await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send(wellData)
        .expect(201)

      expect(wellResponse.body.success).toBe(true)
      expect(wellResponse.body.data.well).toBeDefined()
      testWellId = wellResponse.body.data.well._id

      // Verify well was created with correct data
      const createdWell = await Well.findById(testWellId)
      expect(createdWell.studentId.toString()).toBe(studentUser._id.toString())
      expect(createdWell.status).toBe('pending')
      expect(createdWell.wellType).toBe('bore')

      // Step 2: Check student dashboard shows the well
      const studentDashboard = await request(app)
        .get('/api/dashboard/student')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200)

      expect(studentDashboard.body.data.totalWells).toBe(1)
      expect(studentDashboard.body.data.pendingWells).toBe(1)
      expect(studentDashboard.body.data.remainingWells).toBe(4)

      // Step 3: Check mentor dashboard shows pending well
      const mentorDashboard = await request(app)
        .get('/api/dashboard/mentor')
        .set('Authorization', `Bearer ${mentorToken}`)
        .expect(200)

      expect(mentorDashboard.body.data.pendingWells).toBe(1)
      expect(mentorDashboard.body.data.students).toContain(studentUser._id.toString())

      // Step 4: Mentor approves the well
      const approvalResponse = await request(app)
        .put(`/api/wells/${testWellId}/approve`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ remarks: 'Well documented properly, approved for honorarium' })
        .expect(200)

      expect(approvalResponse.body.success).toBe(true)

      // Verify well status updated
      const approvedWell = await Well.findById(testWellId)
      expect(approvedWell.status).toBe('approved')
      expect(approvedWell.mentorRemarks).toBe('Well documented properly, approved for honorarium')
      expect(approvedWell.reviewedAt).toBeDefined()

      // Step 5: Check honorarium was created
      const studentHonorarium = await Honorarium.findOne({ 
        userId: studentUser._id, 
        wellId: testWellId 
      })
      expect(studentHonorarium).toBeDefined()
      expect(studentHonorarium.amount).toBe(200)
      expect(studentHonorarium.type).toBe('well_approval')

      // Step 6: Check updated dashboards
      const updatedStudentDashboard = await request(app)
        .get('/api/dashboard/student')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200)

      expect(updatedStudentDashboard.body.data.approvedWells).toBe(1)
      expect(updatedStudentDashboard.body.data.pendingWells).toBe(0)
      expect(updatedStudentDashboard.body.data.totalEarnings).toBe(200)

      // Step 7: Check admin analytics
      const adminAnalytics = await request(app)
        .get('/api/dashboard/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)

      expect(adminAnalytics.body.data.totalWells).toBe(1)
      expect(adminAnalytics.body.data.approvedWells).toBe(1)
      expect(adminAnalytics.body.data.totalHonorarium).toBe(200)
    })

    test('should handle well rejection workflow', async () => {
      // Submit a well
      const wellData = {
        latitude: 28.6139,
        longitude: 77.2090,
        address: 'Test Address for Rejection - Complete address for testing',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110001',
        operationalStatus: 'functional',
        depth: 30,
        waterLevel: 15,
        wellType: 'dug',
        primaryUsage: 'domestic',
        ownership: 'community',
        lastMaintenance: new Date('2024-01-01').toISOString(),
        communityNotes: 'Test well for rejection workflow'
      }

      const wellResponse = await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send(wellData)
        .expect(201)

      const wellId = wellResponse.body.data.well._id

      // Mentor rejects the well
      const rejectionResponse = await request(app)
        .put(`/api/wells/${wellId}/reject`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ remarks: 'Insufficient documentation, please resubmit with more details' })
        .expect(200)

      expect(rejectionResponse.body.success).toBe(true)

      // Verify well status and no honorarium created
      const rejectedWell = await Well.findById(wellId)
      expect(rejectedWell.status).toBe('rejected')
      expect(rejectedWell.mentorRemarks).toBe('Insufficient documentation, please resubmit with more details')

      const honorarium = await Honorarium.findOne({ wellId })
      expect(honorarium).toBeNull()

      // Check student dashboard reflects rejection
      const studentDashboard = await request(app)
        .get('/api/dashboard/student')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200)

      expect(studentDashboard.body.data.rejectedWells).toBe(1)
      expect(studentDashboard.body.data.totalEarnings).toBe(0)
    })

    test('should enforce business rules', async () => {
      // Test 5-well limit for students
      const wellData = {
        latitude: 28.6139,
        longitude: 77.2090,
        address: 'Test Address for Business Rules - Complete address for testing',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110001',
        operationalStatus: 'functional',
        depth: 40,
        waterLevel: 20,
        wellType: 'bore',
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date('2024-01-01').toISOString(),
        communityNotes: 'Test well'
      }

      // Submit 5 wells (should succeed)
      for (let i = 0; i < 5; i++) {
        const response = await request(app)
          .post('/api/wells')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            ...wellData,
            latitude: 28.6139 + (i * 0.001),
            longitude: 77.2090 + (i * 0.001)
          })
          .expect(201)
        
        expect(response.body.success).toBe(true)
      }

      // 6th well should fail
      await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          ...wellData,
          latitude: 28.6200,
          longitude: 77.2200
        })
        .expect(400)
    })

    test('should detect duplicate wells', async () => {
      const wellData = {
        latitude: 28.6139,
        longitude: 77.2090,
        address: 'Test Address for Duplicate Detection - Complete address for testing',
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
        communityNotes: 'Original well'
      }

      // Submit first well
      await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send(wellData)
        .expect(201)

      // Submit duplicate well (within 50m radius)
      const duplicateResponse = await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          ...wellData,
          latitude: 28.6140,
          longitude: 77.2091, // Very close coordinates
          communityNotes: 'Duplicate well'
        })
        .expect(400)

      expect(duplicateResponse.body.message).toContain('duplicate')
    })
  })

  describe('Analytics and Reporting', () => {
    test('should generate accurate analytics', async () => {
      // Submit and approve 2 wells through the API workflow
      for (let i = 0; i < 2; i++) {
        const wellData = {
          latitude: 28.6139 + (i * 0.01),
          longitude: 77.2090 + (i * 0.01),
          address: `Test Address ${i} - Complete address for testing`,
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
          communityNotes: `Test well ${i}`
        }

        // Submit well
        const wellResponse = await request(app)
          .post('/api/wells')
          .set('Authorization', `Bearer ${studentToken}`)
          .send(wellData)
          .expect(201)

        // Approve well
        await request(app)
          .put(`/api/wells/${wellResponse.body.data.well._id}/approve`)
          .set('Authorization', `Bearer ${mentorToken}`)
          .send({ remarks: 'Approved for testing' })
          .expect(200)
      }

      // Submit 1 pending well
      const pendingWellData = {
        latitude: 28.6339,
        longitude: 77.2290,
        address: 'Pending Test Address - Complete address for testing',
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
        communityNotes: 'Pending test well'
      }

      await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send(pendingWellData)
        .expect(201)

      // Test admin analytics
      const analytics = await request(app)
        .get('/api/dashboard/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)

      expect(analytics.body.data.totalWells).toBe(3)
      expect(analytics.body.data.approvedWells).toBe(2)
      expect(analytics.body.data.pendingWells).toBe(1)
      expect(analytics.body.data.totalHonorarium).toBe(400) // 2 approved wells * 200 each

      // Test geographic distribution
      const geographic = await request(app)
        .get('/api/dashboard/geographic')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)

      expect(geographic.body.success).toBe(true)
      expect(geographic.body.data).toBeDefined()
    }, 60000) // Increase timeout for this complex test
  })

  describe('Error Handling and Edge Cases', () => {
    test('should handle invalid coordinates', async () => {
      const wellData = {
        latitude: 91, // Invalid latitude (outside world bounds)
        longitude: 181, // Invalid longitude (outside world bounds)
        address: 'Test Address for Invalid Coordinates - Complete address for testing',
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
        communityNotes: 'Test well'
      }

      await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send(wellData)
        .expect(400)
    })

    test('should handle unauthorized access', async () => {
      // Student trying to approve a well
      await request(app)
        .put(`/api/wells/507f1f77bcf86cd799439011/approve`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ remarks: 'Unauthorized approval attempt' })
        .expect(403)

      // Mentor trying to access admin analytics
      await request(app)
        .get('/api/dashboard/admin')
        .set('Authorization', `Bearer ${mentorToken}`)
        .expect(403)
    })

    test('should handle missing authentication', async () => {
      await request(app)
        .get('/api/dashboard/student')
        .expect(401)

      await request(app)
        .post('/api/wells')
        .send({ wellType: 'Borewell' })
        .expect(401)
    })
  })
})