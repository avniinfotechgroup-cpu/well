/**
 * Check Script: Verify Institution IDs
 * 
 * This script only CHECKS and REPORTS issues, does NOT modify database
 * Run this first to see what needs fixing
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function checkInstitutionIds() {
  try {
    console.log('🔄 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database\n');

    // Find all students
    const allStudents = await User.find({
      role: 'student'
    }).select('_id name email institutionId aicteProfile');

    console.log(`📊 Total students in database: ${allStudents.length}\n`);

    // Categorize students
    const correct = [];
    const wrongStudentUid = [];
    const missingInstituteId = [];
    const noAicteProfile = [];

    for (const student of allStudents) {
      // Check if institutionId contains student_uid pattern
      if (/^AICTE-STU/i.test(student.institutionId)) {
        if (student.aicteProfile?.institute_id) {
          wrongStudentUid.push({
            name: student.name,
            email: student.email,
            current: student.institutionId,
            shouldBe: `AICTE-${student.aicteProfile.institute_id}`,
            canFix: '✅ Yes'
          });
        } else {
          missingInstituteId.push({
            name: student.name,
            email: student.email,
            current: student.institutionId,
            issue: 'No institute_id in aicteProfile',
            canFix: '⚠️  Manual'
          });
        }
      } else if (!student.aicteProfile) {
        noAicteProfile.push({
          name: student.name,
          email: student.email,
          current: student.institutionId,
          issue: 'No aicteProfile',
          canFix: '⚠️  Manual'
        });
      } else {
        correct.push({
          name: student.name,
          email: student.email,
          institutionId: student.institutionId
        });
      }
    }

    console.log('='.repeat(80));
    console.log('📊 INSTITUTION ID ANALYSIS');
    console.log('='.repeat(80));
    console.log(`✅ Correct institutionId: ${correct.length}`);
    console.log(`❌ Wrong (using student_uid): ${wrongStudentUid.length}`);
    console.log(`⚠️  Missing institute_id in aicteProfile: ${missingInstituteId.length}`);
    console.log(`⚠️  No aicteProfile: ${noAicteProfile.length}`);
    console.log('='.repeat(80) + '\n');

    if (wrongStudentUid.length > 0) {
      console.log('❌ STUDENTS WITH WRONG INSTITUTION ID (Can be auto-fixed):');
      console.log('-'.repeat(80));
      console.table(wrongStudentUid);
      console.log('\n');
    }

    if (missingInstituteId.length > 0) {
      console.log('⚠️  STUDENTS MISSING institute_id (Need manual fix or re-login):');
      console.log('-'.repeat(80));
      console.table(missingInstituteId);
      console.log('\n');
    }

    if (noAicteProfile.length > 0) {
      console.log('⚠️  STUDENTS WITHOUT aicteProfile (Need manual fix):');
      console.log('-'.repeat(80));
      console.table(noAicteProfile);
      console.log('\n');
    }

    if (correct.length > 0) {
      console.log(`✅ ${correct.length} students have correct institutionId\n`);
    }

    console.log('='.repeat(80));
    console.log('💡 NEXT STEPS:');
    console.log('='.repeat(80));
    if (wrongStudentUid.length > 0) {
      console.log(`1. Run: node scripts/fix-institution-ids.js`);
      console.log(`   This will fix ${wrongStudentUid.length} students automatically\n`);
    }
    if (missingInstituteId.length > 0 || noAicteProfile.length > 0) {
      console.log(`2. ${missingInstituteId.length + noAicteProfile.length} students need manual attention:`);
      console.log(`   - Ask them to re-login (will fetch latest AICTE data)`);
      console.log(`   - Or manually update their institutionId in database\n`);
    }
    console.log('='.repeat(80) + '\n');

    process.exit(0);

  } catch (error) {
    console.error('❌ Check failed:', error);
    process.exit(1);
  }
}

// Run the check
checkInstitutionIds();
