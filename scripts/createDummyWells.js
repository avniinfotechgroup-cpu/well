const mongoose = require('mongoose')
const User = require('../models/User')
const Well = require('../models/Well')
require('dotenv').config()

/**
 * Create dummy wells data for testing
 */
async function createDummyWells() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI)
    console.log('📊 Connected to MongoDB')

    // Get test users
    const student = await User.findOne({ email: 'student@test.com' })
    const mentor = await User.findOne({ email: 'mentor@test.com' })

    if (!student || !mentor) {
      console.error('❌ Test users not found. Run createTestUsers.js first')
      process.exit(1)
    }

    console.log(`✅ Found student: ${student.name}`)
    console.log(`✅ Found mentor: ${mentor.name}`)

    // Clear existing wells
    await Well.deleteMany({ studentId: student._id })

    // Create dummy wells
    const dummyWells = [
      {
        studentId: student._id,
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [77.5946, 12.9716] // Bangalore
        },
        address: 'Plot No. 123, Main Street, Bangalore',
        state: 'Karnataka',
        district: 'Bengaluru',
        urbanArea: 'Bangalore',
        pincode: '560001',
        wellType: 'bore',
        operationalStatus: 'functional',
        depth: 150,
        waterLevel: 45,
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        images: ['bangalore_well_1.jpg', 'bangalore_well_2.jpg', 'bangalore_well_3.jpg'],
        riskIndicators: [],
        communityNotes: 'Well is in good condition. Local residents use it regularly for domestic purposes.',
        mentorApprovalStatus: 'approved',
        approvalDate: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000),
        approvedBy: mentor._id,
        aiAnalysis: {
          wellTypePrediction: 'bore',
          conditionPrediction: 85,
          confidence: {
            wellType: 0.95,
            condition: 0.88,
            duplication: 0.92,
            overall: 0.92
          }
        },
        createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      },
      {
        studentId: student._id,
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [78.4711, 17.3850] // Hyderabad
        },
        address: 'Apartment 5B, Cyber Towers, Hyderabad',
        state: 'Telangana',
        district: 'Hyderabad',
        urbanArea: 'Hyderabad',
        pincode: '500032',
        wellType: 'dug',
        operationalStatus: 'functional',
        depth: 120,
        waterLevel: 35,
        primaryUsage: 'irrigation',
        ownership: 'community',
        lastMaintenance: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        images: ['hyderabad_well_1.jpg', 'hyderabad_well_2.jpg', 'hyderabad_well_3.jpg'],
        riskIndicators: ['pollution'],
        communityNotes: 'Dug well with water contamination concerns. Needs water quality testing.',
        mentorApprovalStatus: 'pending',
        aiAnalysis: {
          wellTypePrediction: 'dug',
          conditionPrediction: 60,
          confidence: {
            wellType: 0.88,
            condition: 0.75,
            duplication: 0.85,
            overall: 0.83
          }
        },
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
      },
      {
        studentId: student._id,
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [72.8479, 19.0176] // Mumbai
        },
        address: '456 Residential Complex, Mumbai',
        state: 'Maharashtra',
        district: 'Mumbai',
        urbanArea: 'Mumbai',
        pincode: '400050',
        wellType: 'tube',
        operationalStatus: 'functional',
        depth: 80,
        waterLevel: 25,
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        images: ['mumbai_well_1.jpg', 'mumbai_well_2.jpg', 'mumbai_well_3.jpg'],
        riskIndicators: [],
        communityNotes: 'Tube well providing clean drinking water to residential community.',
        mentorApprovalStatus: 'approved',
        approvalDate: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000),
        approvedBy: mentor._id,
        aiAnalysis: {
          wellTypePrediction: 'tube',
          conditionPrediction: 90,
          confidence: {
            wellType: 0.92,
            condition: 0.91,
            duplication: 0.88,
            overall: 0.90
          }
        },
        createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000)
      },
      {
        studentId: student._id,
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [75.7273, 26.9124] // Jaipur
        },
        address: '789 Market Lane, Jaipur',
        state: 'Rajasthan',
        district: 'Jaipur',
        urbanArea: 'Jaipur',
        pincode: '302001',
        wellType: 'tube',
        operationalStatus: 'non-functional',
        depth: 200,
        waterLevel: 150,
        primaryUsage: 'industrial',
        ownership: 'government',
        lastMaintenance: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
        images: ['jaipur_well_1.jpg', 'jaipur_well_2.jpg', 'jaipur_well_3.jpg'],
        riskIndicators: ['encroachment'],
        communityNotes: 'Old government well not in use. Encroached by surrounding structures.',
        mentorApprovalStatus: 'rejected',
        rejectionDate: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
        rejectedBy: mentor._id,
        mentorRemarks: 'Well condition does not meet standards for documentation',
        aiAnalysis: {
          wellTypePrediction: 'tube',
          conditionPrediction: 30,
          confidence: {
            wellType: 0.85,
            condition: 0.82,
            duplication: 0.78,
            overall: 0.82
          }
        },
        createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000)
      },
      {
        studentId: student._id,
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [73.1812, 34.1526] // Srinagar
        },
        address: 'House No. 45, Garden Lane, Srinagar',
        state: 'Jammu and Kashmir',
        district: 'Srinagar',
        urbanArea: 'Srinagar',
        pincode: '190001',
        wellType: 'bore',
        operationalStatus: 'partially-functional',
        depth: 110,
        waterLevel: 50,
        primaryUsage: 'domestic',
        ownership: 'private',
        lastMaintenance: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        images: ['srinagar_well_1.jpg', 'srinagar_well_2.jpg', 'srinagar_well_3.jpg'],
        riskIndicators: [],
        communityNotes: 'Functional bore well serving local household needs.',
        mentorApprovalStatus: 'pending',
        aiAnalysis: {
          wellTypePrediction: 'bore',
          conditionPrediction: 75,
          confidence: {
            wellType: 0.90,
            condition: 0.80,
            duplication: 0.87,
            overall: 0.86
          }
        },
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      },
      {
        studentId: student._id,
        mentorId: mentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [88.3639, 22.5726] // Kolkata
        },
        address: '101 Downtown Complex, Kolkata',
        state: 'West Bengal',
        district: 'Kolkata',
        urbanArea: 'Kolkata',
        pincode: '700001',
        wellType: 'dug',
        operationalStatus: 'functional',
        depth: 95,
        waterLevel: 30,
        primaryUsage: 'irrigation',
        ownership: 'community',
        lastMaintenance: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
        images: ['kolkata_well_1.jpg', 'kolkata_well_2.jpg', 'kolkata_well_3.jpg'],
        riskIndicators: [],
        communityNotes: 'Community dug well used for agricultural irrigation.',
        mentorApprovalStatus: 'approved',
        approvalDate: new Date(Date.now() - 48 * 24 * 60 * 60 * 1000),
        approvedBy: mentor._id,
        aiAnalysis: {
          wellTypePrediction: 'dug',
          conditionPrediction: 82,
          confidence: {
            wellType: 0.91,
            condition: 0.85,
            duplication: 0.88,
            overall: 0.88
          }
        },
        createdAt: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000)
      }
    ]

    // Insert wells
    const insertedWells = await Well.insertMany(dummyWells)
    console.log(`\n✅ Created ${insertedWells.length} dummy wells`)

    // Log summary
    const summary = {
      approved: insertedWells.filter(w => w.mentorApprovalStatus === 'approved').length,
      pending: insertedWells.filter(w => w.mentorApprovalStatus === 'pending').length,
      rejected: insertedWells.filter(w => w.mentorApprovalStatus === 'rejected').length,
      total: insertedWells.length
    }

    console.log('\n📊 Well Approval Summary:')
    console.log(`   ✅ Approved: ${summary.approved}`)
    console.log(`   ⏳ Pending: ${summary.pending}`)
    console.log(`   ❌ Rejected: ${summary.rejected}`)
    console.log(`   📝 Total: ${summary.total}`)

    // Update student's wellsSubmitted count
    await User.findByIdAndUpdate(
      student._id,
      { wellsSubmitted: dummyWells.length },
      { new: true }
    )

    console.log('\n✅ Updated student wellsSubmitted count')
    console.log('\n🎉 Dummy data creation completed successfully!')

  } catch (error) {
    console.error('❌ Error creating dummy wells:', error)
    process.exit(1)
  } finally {
    await mongoose.connection.close()
    process.exit(0)
  }
}

createDummyWells()
