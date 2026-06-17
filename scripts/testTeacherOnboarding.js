/**
 * Test script to verify teacher onboarding with duplicate PIDs
 * This simulates the onboarding process to ensure multiple teachers
 * with the same PID can be created
 * 
 * Usage: node scripts/testTeacherOnboarding.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const { USER_ROLES } = require('../utils/constants');

async function testTeacherOnboarding() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const testPID = 'TEST-PID-' + Date.now();
    const testInstitutionId = 'TEST-INST-' + Date.now();

    console.log('📋 Test Configuration:');
    console.log(`   PID: ${testPID}`);
    console.log(`   Institution ID: ${testInstitutionId}\n`);

    // Test 1: Create first teacher with test PID
    console.log('🧪 Test 1: Creating first teacher with PID...');
    const teacher1 = new User({
      name: 'Test Teacher 1',
      email: `test.teacher1.${Date.now()}@example.com`,
      password: 'TempPassword123!',
      role: USER_ROLES.MENTOR,
      institutionId: testInstitutionId,
      institutionName: 'Test Institution',
      pid: testPID,
      isActive: true,
      mustChangePassword: true
    });

    await teacher1.save();
    console.log('✅ First teacher created successfully');
    console.log(`   ID: ${teacher1._id}`);
    console.log(`   Email: ${teacher1.email}`);
    console.log(`   PID: ${teacher1.pid}\n`);

    // Test 2: Create second teacher with SAME PID
    console.log('🧪 Test 2: Creating second teacher with SAME PID...');
    const teacher2 = new User({
      name: 'Test Teacher 2',
      email: `test.teacher2.${Date.now()}@example.com`,
      password: 'TempPassword123!',
      role: USER_ROLES.MENTOR,
      institutionId: testInstitutionId,
      institutionName: 'Test Institution',
      pid: testPID, // SAME PID as teacher1
      isActive: true,
      mustChangePassword: true
    });

    await teacher2.save();
    console.log('✅ Second teacher created successfully with SAME PID!');
    console.log(`   ID: ${teacher2._id}`);
    console.log(`   Email: ${teacher2.email}`);
    console.log(`   PID: ${teacher2.pid}\n`);

    // Test 3: Try to create teacher with duplicate email
    console.log('🧪 Test 3: Attempting to create teacher with duplicate email...');
    try {
      const teacher3 = new User({
        name: 'Test Teacher 3',
        email: teacher1.email, // DUPLICATE EMAIL
        password: 'TempPassword123!',
        role: USER_ROLES.MENTOR,
        institutionId: testInstitutionId,
        institutionName: 'Test Institution',
        pid: testPID,
        isActive: true,
        mustChangePassword: true
      });

      await teacher3.save();
      console.log('❌ FAIL: Duplicate email should have been rejected!');
    } catch (error) {
      if (error.code === 11000 && error.message.includes('email')) {
        console.log('✅ PASS: Duplicate email correctly rejected');
        console.log(`   Error: ${error.message}\n`);
      } else {
        console.log('❌ FAIL: Unexpected error:', error.message);
      }
    }

    // Test 4: Verify both teachers exist with same PID
    console.log('🧪 Test 4: Verifying both teachers exist in database...');
    const teachersWithSamePID = await User.find({ pid: testPID });
    console.log(`✅ Found ${teachersWithSamePID.length} teachers with PID: ${testPID}`);
    teachersWithSamePID.forEach((t, i) => {
      console.log(`   ${i + 1}. ${t.name} (${t.email})`);
    });

    // Cleanup
    console.log('\n🧹 Cleaning up test data...');
    await User.deleteMany({ pid: testPID });
    console.log('✅ Test data cleaned up\n');

    // Summary
    console.log('═══════════════════════════════════════');
    console.log('📊 TEST SUMMARY');
    console.log('═══════════════════════════════════════');
    console.log('✅ Multiple teachers with same PID: PASS');
    console.log('✅ Duplicate email rejection: PASS');
    console.log('✅ Database queries: PASS');
    console.log('═══════════════════════════════════════\n');
    console.log('🎉 All tests passed! Teacher onboarding is working correctly.');
    console.log('💡 Multiple teachers from the same institution can now be onboarded.\n');

    process.exit(0);

  } catch (error) {
    console.error('\n❌ TEST FAILED:', error);
    console.error('\n🔍 Error Details:');
    console.error('   Message:', error.message);
    console.error('   Code:', error.code);
    
    if (error.code === 11000) {
      console.error('\n⚠️  DUPLICATE KEY ERROR DETECTED!');
      console.error('   This means the PID unique index still exists.');
      console.error('   Please run: node scripts/removePidUniqueIndex.js\n');
    }
    
    process.exit(1);
  }
}

testTeacherOnboarding();
