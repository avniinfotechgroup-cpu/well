const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const User = require('../models/User')
const Well = require('../models/Well')
const Honorarium = require('../models/Honorarium')
require('dotenv').config()

/**
 * Create test users for system demonstration
 */
async function createTestUsers() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI)
    console.log('📊 Connected to MongoDB')

    // Clear existing test users
    await User.deleteMany({ email: { $regex: /@test\.com$/ } })
    await Well.deleteMany({})
    await Honorarium.deleteMany({})
    console.log('🧹 Cleared existing test data')

    // Create test users
    const testUsers = [
      {
        name: 'John Student',
        email: 'student@test.com',
        password: await bcrypt.hash('password123', 12),
        role: 'student',
        internshipId: 'STU001',
        institutionId: 'INST001',
        isActive: true,
        wellsSubmitted: 4,
        totalHonorariumEarned: 600
      },
      {
        name: 'Sarah Mentor',
        email: 'mentor@test.com',
        password: await bcrypt.hash('password123', 12),
        role: 'mentor',
        internshipId: 'MEN001',
        institutionId: 'INST001',
        isActive: true,
        assignedStudents: []
      },
      {
        name: 'Admin User',
        email: 'admin@test.com',
        password: await bcrypt.hash('password123', 12),
        role: 'admin',
        institutionId: 'INST001',
        isActive: true
      },
      {
        name: 'Super Admin',
        email: 'superadmin@test.com',
        password: await bcrypt.hash('password123', 12),
        role: 'superadmin',
        institutionId: 'INST001',
        isActive: true
      },
      // Additional test students
      {
        name: 'Alice Student',
        email: 'alice@test.com',
        password: await bcrypt.hash('password123', 12),
        role: 'student',
        internshipId: 'STU002',
        institutionId: 'INST001',
        isActive: true,
        wellsSubmitted: 2,
        totalHonorariumEarned: 400
      },
      {
        name: 'Bob Student',
        email: 'bob@test.com',
        password: await bcrypt.hash('password123', 12),
        role: 'student',
        internshipId: 'STU003',
        institutionId: 'INST001',
        isActive: true,
        wellsSubmitted: 1,
        totalHonorariumEarned: 200
      }
    ]

    const createdUsers = await User.insertMany(testUsers)
    console.log(`✅ Created ${createdUsers.length} test users`)

    // Assign students to mentor
    const mentor = createdUsers.find(u => u.role === 'mentor')
    const students = createdUsers.filter(u => u.role === 'student')
    
    // Update mentor with assigned students
    mentor.assignedStudents = students.map(s => s._id)
    await mentor.save()

    // Update students with mentor assignment
    for (const student of students) {
      student.mentorId = mentor._id
      await student.save()
    }

    console.log('👥 Assigned students to mentor')

    // Create some sample wells for demonstration
    const sampleWells = [
      // Wells for student@test.com (John Student) - 3 approved, 1 pending
      {
        studentId: students[0]._id, // John (student@test.com)
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.2090, 28.6139] // Delhi
        },
        address: 'Connaught Place, New Delhi, Delhi 110001, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110001',
        operationalStatus: 'functional',
        depth: 45,
        waterLevel: 20,
        wellType: 'bore',
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date('2024-01-15'),
        riskIndicators: ['pollution'],
        images: ['john-well1-1.jpg', 'john-well1-2.jpg', 'john-well1-3.jpg'],
        status: 'approved',
        communityNotes: 'Well serves 15 families in the area. Water quality is generally good but shows signs of pollution.',
        mentorRemarks: 'Well documented properly with clear images and detailed notes.',
        reviewedAt: new Date('2024-02-15'),
        createdAt: new Date('2024-02-10')
      },
      {
        studentId: students[0]._id, // John (student@test.com)
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.2290, 28.6339] // Delhi
        },
        address: 'Karol Bagh, New Delhi, Delhi 110005, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110005',
        operationalStatus: 'functional',
        depth: 55,
        waterLevel: 28,
        wellType: 'dug',
        primaryUsage: 'irrigation',
        ownership: 'community',
        lastMaintenance: new Date('2024-01-20'),
        riskIndicators: ['encroachment'],
        images: ['john-well2-1.jpg', 'john-well2-2.jpg', 'john-well2-3.jpg'],
        status: 'approved',
        communityNotes: 'Community well used for irrigation. Well maintained by local farmers.',
        mentorRemarks: 'Excellent documentation with proper GPS coordinates.',
        reviewedAt: new Date('2024-02-16'),
        createdAt: new Date('2024-02-11')
      },
      {
        studentId: students[0]._id, // John (student@test.com)
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.2490, 28.6439] // Delhi
        },
        address: 'Rohini, New Delhi, Delhi 110085, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110085',
        operationalStatus: 'functional',
        depth: 65,
        waterLevel: 35,
        wellType: 'tube',
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date('2024-02-01'),
        riskIndicators: ['industrial'],
        images: ['john-well3-1.jpg', 'john-well3-2.jpg', 'john-well3-3.jpg'],
        status: 'approved',
        communityNotes: 'Private tube well serving residential colony. Good water quality.',
        mentorRemarks: 'Complete submission with all required documentation.',
        reviewedAt: new Date('2024-02-17'),
        createdAt: new Date('2024-02-12')
      },
      {
        studentId: students[0]._id, // John (student@test.com) - PENDING
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.2690, 28.6539] // Delhi
        },
        address: 'Pitampura, New Delhi, Delhi 110034, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110034',
        operationalStatus: 'partially-functional',
        depth: 40,
        waterLevel: 18,
        wellType: 'bore',
        primaryUsage: 'commercial',
        ownership: 'private',
        lastMaintenance: new Date('2024-01-10'),
        riskIndicators: ['waste', 'pollution'],
        images: ['john-well4-1.jpg', 'john-well4-2.jpg', 'john-well4-3.jpg'],
        status: 'pending',
        communityNotes: 'Commercial well needs maintenance. Water scarcity during summer.',
        createdAt: new Date('2024-02-18')
      },
      // Wells for Alice
      {
        studentId: students[1]._id, // Alice
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.2890, 28.6739] // Delhi
        },
        address: 'Dwarka, New Delhi, Delhi 110075, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110075',
        operationalStatus: 'functional',
        depth: 48,
        waterLevel: 22,
        wellType: 'bore',
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date('2024-01-25'),
        riskIndicators: ['pollution'],
        images: ['alice-well1-1.jpg', 'alice-well1-2.jpg', 'alice-well1-3.jpg'],
        status: 'approved',
        communityNotes: 'Well serves residential area. Regular maintenance being done.',
        mentorRemarks: 'Good quality submission with proper documentation.',
        reviewedAt: new Date('2024-02-14'),
        createdAt: new Date('2024-02-10')
      },
      {
        studentId: students[1]._id, // Alice
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.3090, 28.6939] // Delhi
        },
        address: 'Janakpuri, New Delhi, Delhi 110058, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110058',
        operationalStatus: 'functional',
        depth: 52,
        waterLevel: 26,
        wellType: 'dug',
        primaryUsage: 'irrigation',
        ownership: 'community',
        lastMaintenance: new Date('2024-01-28'),
        riskIndicators: ['encroachment'],
        images: ['alice-well2-1.jpg', 'alice-well2-2.jpg', 'alice-well2-3.jpg'],
        status: 'approved',
        communityNotes: 'Community well for agriculture. Maintained by local farmers.',
        mentorRemarks: 'Proper documentation with risk assessment.',
        reviewedAt: new Date('2024-02-15'),
        createdAt: new Date('2024-02-11')
      },
      // Wells for Bob
      {
        studentId: students[2]._id, // Bob
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.1990, 28.5939] // Delhi
        },
        address: 'Lajpat Nagar, New Delhi, Delhi 110024, India',
        state: 'Delhi',
        district: 'New Delhi',
        pincode: '110024',
        operationalStatus: 'partially-functional',
        depth: 35,
        waterLevel: 15,
        wellType: 'bore',
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date('2023-12-01'),
        riskIndicators: ['industrial', 'waste'],
        images: ['bob-well1-1.jpg', 'bob-well1-2.jpg', 'bob-well1-3.jpg'],
        status: 'approved',
        communityNotes: 'Well has structural damage and water scarcity issues. Needs maintenance.',
        mentorRemarks: 'Well documented with proper risk assessment.',
        reviewedAt: new Date('2024-02-13'),
        createdAt: new Date('2024-02-09')
      }
    ]

    const createdWells = await Well.insertMany(sampleWells)
    console.log(`🏗️ Created ${createdWells.length} sample wells`)

    // Create honorarium records for approved wells
    const approvedWells = createdWells.filter(w => w.status === 'approved')
    const honorariumRecords = approvedWells.map(well => ({
      userId: well.studentId,
      wellId: well._id,
      userRole: 'student',
      amount: 200,
      type: 'well_approval',
      status: 'paid',
      description: `Honorarium for approved well at ${well.address}`,
      institutionId: 'INST001',
      createdAt: well.reviewedAt
    }))

    await Honorarium.insertMany(honorariumRecords)
    console.log(`💰 Created ${honorariumRecords.length} honorarium records`)

    // Update student totals
    for (const student of students) {
      const studentWells = createdWells.filter(w => w.studentId.toString() === student._id.toString())
      const approvedCount = studentWells.filter(w => w.status === 'approved').length
      
      student.wellsSubmitted = studentWells.length
      student.totalHonorariumEarned = approvedCount * 200
      await student.save()
    }

    console.log('📊 Updated student statistics')

    console.log('\n' + '='.repeat(60))
    console.log('🎉 TEST USERS CREATED SUCCESSFULLY!')
    console.log('='.repeat(60))
    
    console.log('\n👤 LOGIN CREDENTIALS:')
    console.log('─'.repeat(40))
    console.log('🎓 STUDENT ACCOUNT (MAIN - John):')
    console.log('   Email: student@test.com')
    console.log('   Password: password123')
    console.log('   Role: Student (3 approved + 1 pending wells, ₹600 earned)')
    console.log('')
    console.log('🎓 STUDENT ACCOUNT (Alice):')
    console.log('   Email: alice@test.com')
    console.log('   Password: password123')
    console.log('   Role: Student (2 approved wells, ₹400 earned)')
    console.log('')
    console.log('🎓 STUDENT ACCOUNT (Bob):')
    console.log('   Email: bob@test.com')
    console.log('   Password: password123')
    console.log('   Role: Student (1 approved well, ₹200 earned)')
    console.log('')
    console.log('👨‍🏫 MENTOR ACCOUNT:')
    console.log('   Email: mentor@test.com')
    console.log('   Password: password123')
    console.log('   Role: Mentor (3 students assigned, 1 pending review)')
    console.log('')
    console.log('👨‍💼 ADMIN ACCOUNT:')
    console.log('   Email: admin@test.com')
    console.log('   Password: password123')
    console.log('   Role: Admin (full system access)')
    console.log('')
    console.log('🔧 SUPERADMIN ACCOUNT:')
    console.log('   Email: superadmin@test.com')
    console.log('   Password: password123')
    console.log('   Role: Superadmin (complete system control)')
    
    console.log('\n🌐 ACCESS URLS:')
    console.log('─'.repeat(40))
    console.log('🖥️  Web Application: http://localhost:3000')
    console.log('📱 Mobile App: Use Expo Go app with QR code')
    console.log('🔗 API Health Check: http://localhost:5000/health')
    console.log('📊 API Documentation: Available in docs/API_DOCUMENTATION.md')
    
    console.log('\n📊 SAMPLE DATA CREATED:')
    console.log('─'.repeat(40))
    console.log('• John (student@test.com): 3 approved + 1 pending wells, ₹600 earned')
    console.log('• Alice (alice@test.com): 2 approved wells, ₹400 earned')
    console.log('• Bob (bob@test.com): 1 approved well, ₹200 earned')
    console.log('• Total: 6 approved wells + 1 pending')
    console.log('• ₹1200 total honorarium paid')
    console.log('• Geographic data around Delhi NCR')
    console.log('• Various well types and risk indicators')
    
    console.log('\n🧪 TESTING SCENARIOS:')
    console.log('─'.repeat(40))
    console.log('1. Login as student@test.com (Has data - 3 approved + 1 pending)')
    console.log('2. Login as alice@test.com (Has 2 approved wells)')
    console.log('3. Login as mentor@test.com (Can review 1 pending well)')
    console.log('4. Login as admin@test.com (View system analytics)')
    console.log('5. Test mobile app with any student account')
    
    console.log('='.repeat(60))

  } catch (error) {
    console.error('❌ Error creating test users:', error)
  } finally {
    await mongoose.connection.close()
    console.log('📊 Database connection closed')
  }
}

// Run the script
createTestUsers()