/**
 * Test script to verify mentor assignment logic and diagnose institutionId matching issues
 * Run with: node test-mentor-assignment.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const { USER_ROLES } = require('./utils/constants');
const { institutionIdVariants, institutionIdsMatch, normalizeInstitutionId } = require('./utils/institutionId');

async function testMentorAssignment() {
  try {
    console.log('🔌 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database\n');

    // Test 1: Check institutionId formats
    console.log('📊 Test 1: Checking institutionId formats...\n');
    const sampleStudents = await User.find({ role: USER_ROLES.STUDENT }).limit(10).lean();
    const sampleMentors = await User.find({ role: USER_ROLES.MENTOR }).limit(10).lean();
    
    console.log('Student institutionId formats:');
    const studentInstitutions = new Set();
    sampleStudents.forEach(s => {
      console.log(`  ${s.email}: "${s.institutionId}" (normalized: "${normalizeInstitutionId(s.institutionId)}")`);
      studentInstitutions.add(s.institutionId);
    });
    
    console.log('\nMentor institutionId formats:');
    const mentorInstitutions = new Set();
    sampleMentors.forEach(m => {
      console.log(`  ${m.email}: "${m.institutionId}" (normalized: "${normalizeInstitutionId(m.institutionId)}")`);
      mentorInstitutions.add(m.institutionId);
    });

    // Test 2: Check matching logic
    console.log('\n📊 Test 2: Testing institutionId matching...\n');
    for (const student of sampleStudents.slice(0, 5)) {
      console.log(`\nStudent: ${student.email}`);
      console.log(`  institutionId: "${student.institutionId}"`);
      console.log(`  Variants: ${JSON.stringify(institutionIdVariants(student.institutionId))}`);
      
      // Old logic (wrong)
      const oldMatchMentors = sampleMentors.filter(
        m => m.institutionId === student.institutionId
      );
      console.log(`  ❌ Old logic matches: ${oldMatchMentors.length} mentors`);
      
      // New logic (correct)
      const variants = institutionIdVariants(student.institutionId);
      const newMatchMentors = sampleMentors.filter(
        m => variants.includes(m.institutionId) || institutionIdsMatch(m.institutionId, student.institutionId)
      );
      console.log(`  ✅ New logic matches: ${newMatchMentors.length} mentors`);
      
      if (newMatchMentors.length > 0) {
        newMatchMentors.forEach(m => {
          console.log(`     - ${m.email} (institutionId: "${m.institutionId}")`);
        });
      }
    }

    // Test 3: Check available mentors
    console.log('\n📊 Test 3: Finding available mentors...\n');
    const availableMentors = await User.findAvailableMentors();
    console.log(`Found ${availableMentors.length} available mentors:`);
    availableMentors.forEach(mentor => {
      console.log(`  - ${mentor.email} (${mentor.institutionName || mentor.institutionId}) - ${mentor.assignedStudentsCount || 0}/10 students`);
    });
    console.log();

    // Test 4: Check specific student (Randhir kumar Sharma from screenshot)
    console.log('📊 Test 4: Checking specific problematic student...\n');
    const problemStudent = await User.findOne({ 
      name: /Randhir.*kumar.*Sharma/i,
      role: USER_ROLES.STUDENT 
    }).lean();
    
    if (problemStudent) {
      console.log(`Found student: ${problemStudent.name}`);
      console.log(`  Email: ${problemStudent.email}`);
      console.log(`  institutionId: "${problemStudent.institutionId}"`);
      console.log(`  institutionName: "${problemStudent.institutionName}"`);
      console.log(`  mentorId: ${problemStudent.mentorId || 'NOT ASSIGNED'}`);
      console.log(`  isActive: ${problemStudent.isActive}`);
      
      if (problemStudent.mentorId) {
        const assignedMentor = await User.findById(problemStudent.mentorId).lean();
        if (assignedMentor) {
          console.log(`\n  Assigned Mentor: ${assignedMentor.name}`);
          console.log(`    Email: ${assignedMentor.email}`);
          console.log(`    institutionId: "${assignedMentor.institutionId}"`);
          console.log(`    isActive: ${assignedMentor.isActive}`);
          console.log(`    assignedStudents: ${assignedMentor.assignedStudents?.length || 0}/10`);
          
          // Check if institutionIds match
          const idsMatch = institutionIdsMatch(problemStudent.institutionId, assignedMentor.institutionId);
          console.log(`    Institution Match: ${idsMatch ? '✅' : '❌'}`);
        }
      }
      
      // Find available mentors for this student
      console.log(`\n  Searching for available mentors...`);
      const variants = institutionIdVariants(problemStudent.institutionId);
      console.log(`  Checking variants: ${JSON.stringify(variants)}`);
      
      const matchedMentors = await User.find({
        role: USER_ROLES.MENTOR,
        institutionId: { $in: variants },
        isActive: true
      }).lean();
      
      console.log(`  Found ${matchedMentors.length} active mentors in same institution:`);
      matchedMentors.forEach(m => {
        console.log(`    - ${m.name} (${m.email})`);
        console.log(`      institutionId: "${m.institutionId}"`);
        console.log(`      assignedStudents: ${m.assignedStudents?.length || 0}/10`);
      });
    } else {
      console.log('Student "Randhir kumar Sharma" not found in database');
    }

    // Test 5: Check students with mentor assignments
    console.log('\n📊 Test 5: Checking students with mentor assignments...\n');
    const students = await User.find({ role: USER_ROLES.STUDENT }).limit(10);
    
    for (const student of students) {
      console.log(`Student: ${student.email} (${student.institutionName || student.institutionId})`);
      
      if (!student.mentorId) {
        console.log('  ⚠️  No mentor assigned\n');
        continue;
      }

      const mentor = await User.findById(student.mentorId);
      if (!mentor) {
        console.log('  ❌ Assigned mentor not found in database\n');
        continue;
      }

      console.log(`  Assigned Mentor: ${mentor.email}`);
      console.log(`  Student institutionId: "${student.institutionId}"`);
      console.log(`  Mentor institutionId: "${mentor.institutionId}"`);
      
      const idsMatch = institutionIdsMatch(student.institutionId, mentor.institutionId);
      console.log(`  Institution Match: ${idsMatch ? '✅' : '❌'}`);
      console.log(`  Mentor Active: ${mentor.isActive ? '✅' : '❌'}`);
      console.log(`  Mentor Students: ${mentor.assignedStudents?.length || 0}/10`);
      
      // Check if mentor is available
      const isAvailable = mentor.isActive && (mentor.assignedStudents?.length || 0) < 10;
      
      if (!isAvailable) {
        console.log('  ⚠️  Mentor is UNAVAILABLE');
        if (!mentor.isActive) {
          console.log('     Reason: Mentor is inactive');
        } else {
          console.log('     Reason: Mentor has reached maximum capacity');
        }
        
        // Check for alternative mentors
        const variants = institutionIdVariants(student.institutionId);
        const alternativeMentors = availableMentors.filter(
          m => variants.includes(m.institutionId) || institutionIdsMatch(m.institutionId, student.institutionId)
        );
        
        if (alternativeMentors.length > 0) {
          console.log(`  ✅ ${alternativeMentors.length} alternative mentor(s) available`);
        } else {
          console.log('  ❌ NO alternative mentors available - SUBMISSION WILL FAIL');
        }
      } else {
        console.log('  ✅ Mentor is available - submission will succeed');
      }
      console.log();
    }

    // Test 6: Institution-wise mentor availability
    console.log('📊 Test 6: Institution-wise mentor availability...\n');
    const institutions = await User.aggregate([
      { $match: { role: { $in: [USER_ROLES.STUDENT, USER_ROLES.MENTOR] } } },
      {
        $group: {
          _id: '$institutionId',
          institutionName: { $first: '$institutionName' },
          studentCount: {
            $sum: { $cond: [{ $eq: ['$role', USER_ROLES.STUDENT] }, 1, 0] }
          },
          mentorCount: {
            $sum: { $cond: [{ $eq: ['$role', USER_ROLES.MENTOR] }, 1, 0] }
          }
        }
      },
      { $sort: { studentCount: -1 } }
    ]);

    console.log('Institution-wise breakdown:');
    for (const inst of institutions) {
      const normalized = normalizeInstitutionId(inst._id);
      const variants = institutionIdVariants(inst._id);
      
      const instMentors = availableMentors.filter(
        m => variants.includes(m.institutionId) || normalizeInstitutionId(m.institutionId) === normalized
      );
      
      const status = instMentors.length > 0 ? '✅' : '❌';
      console.log(`${status} ${inst.institutionName || inst._id}`);
      console.log(`   InstitutionId: "${inst._id}" (normalized: "${normalized}")`);
      console.log(`   Students: ${inst.studentCount}, Total Mentors: ${inst.mentorCount}, Available: ${instMentors.length}`);
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

// Run the test
testMentorAssignment();
