/**
 * Create COMPLETE fake honorarium test data
 * Creates: Students + Mentors + Approved Wells + Bank Details
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Well = require('../models/Well');

// Fake students data (32 students with wells)
const fakeStudentsData = [
  { name: 'Anirudh Kumar', email: 'bholubabu03@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Himesh Maisuriya', email: 'divyesh01maisuriya@gmail.com', wells: 5, institution: 'GOVERNMENT POLYTECHNIC,NAVSARI', institutionId: '1-19292832' },
  { name: 'Prem Sonawane', email: 'premson2008@gmail.com', wells: 5, institution: 'GOVERNMENT POLYTECHNIC,NAVSARI', institutionId: '1-19292832' },
  { name: 'Basit Shaikh', email: 'shaikhbasit593@gmail.com', wells: 5, institution: 'GOVERNMENT POLYTECHNIC,NAVSARI', institutionId: '1-19292832' },
  { name: 'Kuldip Chauhan', email: 'kc4648372@gmail.com', wells: 5, institution: 'GOVERNMENT POLYTECHNIC,NAVSARI', institutionId: '1-19292832' },
  { name: 'Patel Keyulkumar', email: 'pkeyul620@gmail.com', wells: 5, institution: 'GOVERNMENT POLYTECHNIC,NAVSARI', institutionId: '1-19292832' },
  { name: 'Md Fahad', email: 'mdfahadfadd@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Ashish Kumar', email: 'ashish2692007@gmail.com', wells: 5, institution: 'An college', institutionId: '1-19292831' },
  { name: 'Mukesh Kumar', email: 'xukeshkumar7781@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Aman Raj', email: 'amanarya6450@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Khushboo Kumari', email: 'kkaurangabad1@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Dewashish Kumar', email: 'deepak1279gmai@gmail.com', wells: 5, institution: 'A.N college patna', institutionId: '1-19292831' },
  { name: 'Satyajeet Kumar', email: 'satyajeetkr29@gmail.com', wells: 5, institution: 'Patliputra university', institutionId: '1-19292833' },
  { name: 'Priyanka Kumari', email: 'priyanka626828@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Harshika Kumari', email: 'harsikakumari6@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Rahul Kumar Singh', email: 'rahulsingh83585@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Nazia Tabassum', email: 'naziatabassum7861@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Chandrika Kumari', email: 'kumarichandrika0765@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Aarti Kumari', email: 'aarti2207kumari@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Anushka Mehta', email: 'anushka.mehta320@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Vishal Kumar', email: 'vk9459180@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Priti Kumari', email: 'amairasnh@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'Utkarsh Roy', email: 'royutkarsh4@gmail.com', wells: 5, institution: 'KEJRIWAL INSTITUTE', institutionId: '1-19292834' },
  { name: 'HIMANSHU', email: 'rajhimanshu227.hr@gmail.com', wells: 4, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Riya Singh', email: 'riyasingh73699@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'RAJVEER KUMAR', email: 'rajveerrealme@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Mritunjay Kumar', email: 'kishu8809@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Utpal Raj', email: 'utpalrajchem@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'NEHA KUMARI', email: 'nehasatyarthi37@gmail.com', wells: 5, institution: 'Anugrah Narayan College,Patna', institutionId: '1-19292831' },
  { name: 'Anamika Kumari', email: 'anmamikaks@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Niraj Kumar', email: 'ns18012005@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
  { name: 'Anand Bipul', email: 'scriptlessanand@gmail.com', wells: 5, institution: 'ANUGRAH NARAYAN COLLEGE, PATNA', institutionId: '1-19292831' },
];

async function createCompleteHonorariumData() {
  try {
    console.log('🔌 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database\n');

    const hashedPassword = await bcrypt.hash('password123', 10);

    // Step 1: Create fake mentors for each institution
    console.log('👨‍🏫 Creating fake mentors...');
    const institutions = [...new Set(fakeStudentsData.map(s => s.institutionId))];
    const mentorsByInstitution = {};

    for (const instId of institutions) {
      const mentorEmail = `mentor-${instId}@test.com`;
      let mentor = await User.findOne({ email: mentorEmail });
      
      if (!mentor) {
        mentor = await User.create({
          name: `Test Mentor ${instId}`,
          email: mentorEmail,
          password: hashedPassword,
          role: 'mentor',
          institutionId: instId,
          institutionName: fakeStudentsData.find(s => s.institutionId === instId)?.institution || 'Test Institution',
          isActive: true,
          assignedStudents: []
        });
        console.log(`✅ Created mentor: ${mentor.email}`);
      }
      mentorsByInstitution[instId] = mentor;
    }

    // Step 2: Create fake students
    console.log('\n👨‍🎓 Creating fake students with approved wells...');
    let studentsCreated = 0;
    let wellsCreated = 0;

    for (const studentData of fakeStudentsData) {
      try {
        // Check if student exists
        let student = await User.findOne({ email: studentData.email });
        
        if (!student) {
          const mentor = mentorsByInstitution[studentData.institutionId];
          
          student = await User.create({
            name: studentData.name,
            email: studentData.email,
            password: hashedPassword,
            role: 'student',
            institutionId: studentData.institutionId,
            institutionName: studentData.institution,
            state: 'Test State',
            city: 'Test City',
            isActive: true,
            mentorId: mentor._id
          });

          // Update mentor's assignedStudents
          await User.findByIdAndUpdate(mentor._id, {
            $addToSet: { assignedStudents: student._id }
          });

          studentsCreated++;
        }

        // Create approved wells
        const existingWells = await Well.countDocuments({
          studentId: student._id,
          mentorApprovalStatus: 'approved'
        });

        const wellsToCreate = studentData.wells - existingWells;
        
        if (wellsToCreate > 0) {
          for (let i = 0; i < wellsToCreate; i++) {
            const mentor = mentorsByInstitution[studentData.institutionId];
            
            await Well.create({
              studentId: student._id,
              mentorId: mentor._id,
              wellType: 'open-well',
              operationalStatus: 'functional',
              depth: 15 + Math.random() * 10,
              waterLevel: 5 + Math.random() * 5,
              primaryUsage: 'domestic',
              ownership: 'private',
              address: `Test Well Address ${i + 1}`,
              state: 'Bihar',
              district: 'Patna',
              pincode: '800001',
              latitude: 25.5941 + (Math.random() - 0.5) * 0.1,
              longitude: 85.1376 + (Math.random() - 0.5) * 0.1,
              geoLocation: {
                type: 'Point',
                coordinates: [85.1376 + (Math.random() - 0.5) * 0.1, 25.5941 + (Math.random() - 0.5) * 0.1]
              },
              images: [
                `https://picsum.photos/800/600?random=${Date.now()}-1`,
                `https://picsum.photos/800/600?random=${Date.now()}-2`,
                `https://picsum.photos/800/600?random=${Date.now()}-3`
              ],
              imageHashes: [
                `a1b2c3d4e5f6${i}1234567890abcdef1234567890abcdef1234567890abcdef123456`,
                `b2c3d4e5f6a1${i}234567890abcdef1234567890abcdef1234567890abcdef123456`,
                `c3d4e5f6a1b2${i}34567890abcdef1234567890abcdef1234567890abcdef123456`
              ],
              communityNotes: 'Test well for honorarium verification',
              mentorApprovalStatus: 'approved',
              mentorApprovedAt: new Date(),
              mentorRemarks: 'Approved for honorarium testing',
              aiVerification: {
                verified: true,
                status: 'approved',
                confidence: 92 + Math.random() * 8,
                estimatedDepth: 15,
                waterLevelMeters: 5,
                remarks: 'AI verified test well',
                model: 'test-model-v1',
                verificationDate: new Date()
              },
              submittedAt: new Date(Date.now() - (i + 1) * 24 * 60 * 60 * 1000),
              createdAt: new Date(Date.now() - (i + 1) * 24 * 60 * 60 * 1000),
              updatedAt: new Date()
            });

            wellsCreated++;
          }
        }

        console.log(`✅ ${student.name}: ${studentData.wells} wells (₹${studentData.wells * 200})`);

      } catch (error) {
        console.error(`❌ Error creating ${studentData.name}:`, error.message);
      }
    }

    console.log('\n📊 Summary:');
    console.log(`   Mentors Created: ${Object.keys(mentorsByInstitution).length}`);
    console.log(`   Students Created: ${studentsCreated}`);
    console.log(`   Wells Created: ${wellsCreated}`);
    console.log(`   Total Honorarium: ₹${wellsCreated * 200}`);
    console.log(`   Students with Pending Payment: ${fakeStudentsData.length}`);
    console.log('\n✅ Complete fake honorarium data created!');
    console.log('\n💡 Login credentials:');
    console.log('   Email: Any student email from above');
    console.log('   Password: password123');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

// Run the script
createCompleteHonorariumData();
