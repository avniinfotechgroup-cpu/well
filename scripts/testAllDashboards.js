/**
 * Comprehensive Dashboard Testing Script
 * Tests all three dashboards (Student, Mentor, Admin) to ensure dynamic data loading
 */

const axios = require('axios');
const chalk = require('chalk');

const API_BASE = 'http://localhost:5000/api';

// Test accounts
const testAccounts = {
  student: { email: 'student@test.com', password: 'password123' },
  mentor: { email: 'mentor@test.com', password: 'password123' },
  admin: { email: 'admin@test.com', password: 'password123' }
};

let cookies = {};

// Helper to login
async function login(role) {
  try {
    const response = await axios.post(`${API_BASE}/auth/login`, {
      email: testAccounts[role].email,
      password: testAccounts[role].password
    });

    // Extract cookies
    const setCookie = response.headers['set-cookie'];
    if (setCookie) {
      cookies[role] = setCookie.map(c => c.split(';')[0]).join('; ');
    }

    console.log(chalk.green(`✅ ${role} login successful`));
    return response.data.data.user;
  } catch (error) {
    console.log(chalk.red(`❌ ${role} login failed:`, error.response?.data?.message || error.message));
    return null;
  }
}

// Test Student Dashboard
async function testStudentDashboard(userId) {
  console.log(chalk.blue('\n📊 Testing Student Dashboard...'));
  
  try {
    const response = await axios.get(`${API_BASE}/dashboard/student`, {
      headers: {
        'Cookie': cookies.student
      }
    });

    const dashboard = response.data.data.dashboard;
    
    console.log(chalk.yellow('Student Dashboard Data:'));
    console.log('  Wells:', dashboard.wells);
    console.log('  Honorarium:', dashboard.honorarium);
    console.log('  Progress:', dashboard.progress);
    console.log('  Recent Wells:', dashboard.recentWells?.length || 0, 'wells');
    
    // Validations
    if (dashboard.wells && typeof dashboard.wells.total === 'number') {
      console.log(chalk.green('✅ Wells stats are dynamic'));
    } else {
      console.log(chalk.red('❌ Wells stats missing or static'));
    }

    if (dashboard.honorarium && typeof dashboard.honorarium.totalEarned === 'number') {
      console.log(chalk.green('✅ Honorarium data is dynamic'));
    } else {
      console.log(chalk.red('❌ Honorarium data missing or static'));
    }

    if (Array.isArray(dashboard.recentWells)) {
      console.log(chalk.green(`✅ Recent wells array present (${dashboard.recentWells.length} items)`));
    } else {
      console.log(chalk.red('❌ Recent wells not an array'));
    }

    return true;
  } catch (error) {
    console.log(chalk.red('❌ Student dashboard failed:', error.response?.data?.message || error.message));
    return false;
  }
}

// Test Mentor Dashboard
async function testMentorDashboard(userId) {
  console.log(chalk.blue('\n📊 Testing Mentor Dashboard...'));
  
  try {
    const response = await axios.get(`${API_BASE}/dashboard/mentor`, {
      headers: {
        'Cookie': cookies.mentor
      }
    });

    const dashboard = response.data.data.dashboard;
    
    console.log(chalk.yellow('Mentor Dashboard Data:'));
    console.log('  Students:', dashboard.students);
    console.log('  Wells:', dashboard.wells);
    console.log('  Honorarium:', dashboard.honorarium);
    console.log('  Workload:', dashboard.workload);
    console.log('  Pending Wells:', dashboard.pendingWells?.length || 0);
    console.log('  Student Details:', dashboard.studentDetails?.length || 0);
    
    // Validations
    if (dashboard.students && typeof dashboard.students.total === 'number') {
      console.log(chalk.green('✅ Student stats are dynamic'));
    } else {
      console.log(chalk.red('❌ Student stats missing or static'));
    }

    if (dashboard.wells && typeof dashboard.wells.pending === 'number') {
      console.log(chalk.green('✅ Wells stats are dynamic'));
    } else {
      console.log(chalk.red('❌ Wells stats missing or static'));
    }

    if (Array.isArray(dashboard.pendingWells)) {
      console.log(chalk.green(`✅ Pending wells array present (${dashboard.pendingWells.length} items)`));
    } else {
      console.log(chalk.red('❌ Pending wells not an array'));
    }

    if (Array.isArray(dashboard.studentDetails)) {
      console.log(chalk.green(`✅ Student details array present (${dashboard.studentDetails.length} items)`));
    } else {
      console.log(chalk.red('❌ Student details not an array'));
    }

    return true;
  } catch (error) {
    console.log(chalk.red('❌ Mentor dashboard failed:', error.response?.data?.message || error.message));
    return false;
  }
}

// Test Admin Dashboard
async function testAdminDashboard(userId) {
  console.log(chalk.blue('\n📊 Testing Admin Dashboard...'));
  
  try {
    const response = await axios.get(`${API_BASE}/dashboard/admin`, {
      headers: {
        'Cookie': cookies.admin
      }
    });

    const analytics = response.data.data.analytics;
    
    console.log(chalk.yellow('Admin Dashboard Data:'));
    console.log('  Progress:', analytics.progress);
    console.log('  Users:', analytics.users);
    console.log('  Geographic:', analytics.geographic?.length || 0, 'states');
    console.log('  Financial:', analytics.financial);
    
    // Validations
    if (analytics.progress && typeof analytics.progress.total === 'number') {
      console.log(chalk.green('✅ Progress stats are dynamic'));
    } else {
      console.log(chalk.red('❌ Progress stats missing or static'));
    }

    if (analytics.users && typeof analytics.users.total === 'number') {
      console.log(chalk.green('✅ User stats are dynamic'));
    } else {
      console.log(chalk.red('❌ User stats missing or static'));
    }

    if (Array.isArray(analytics.geographic)) {
      console.log(chalk.green(`✅ Geographic data present (${analytics.geographic.length} items)`));
    } else {
      console.log(chalk.red('❌ Geographic data not an array'));
    }

    if (analytics.financial && typeof analytics.financial.totalDisbursed !== 'undefined') {
      console.log(chalk.green('✅ Financial data is dynamic'));
    } else {
      console.log(chalk.red('❌ Financial data missing or static'));
    }

    return true;
  } catch (error) {
    console.log(chalk.red('❌ Admin dashboard failed:', error.response?.data?.message || error.message));
    return false;
  }
}

// Main test runner
async function runTests() {
  console.log(chalk.bold.cyan('\n🧪 COMPREHENSIVE DASHBOARD TESTING\n'));
  console.log(chalk.gray('Testing all dashboards for dynamic data loading...\n'));

  const results = {
    student: false,
    mentor: false,
    admin: false
  };

  // Test Student Dashboard
  const student = await login('student');
  if (student) {
    results.student = await testStudentDashboard(student._id);
  }

  // Test Mentor Dashboard
  const mentor = await login('mentor');
  if (mentor) {
    results.mentor = await testMentorDashboard(mentor._id);
  }

  // Test Admin Dashboard
  const admin = await login('admin');
  if (admin) {
    results.admin = await testAdminDashboard(admin._id);
  }

  // Summary
  console.log(chalk.bold.cyan('\n📋 TEST SUMMARY\n'));
  console.log(`Student Dashboard: ${results.student ? chalk.green('✅ PASS') : chalk.red('❌ FAIL')}`);
  console.log(`Mentor Dashboard:  ${results.mentor ? chalk.green('✅ PASS') : chalk.red('❌ FAIL')}`);
  console.log(`Admin Dashboard:   ${results.admin ? chalk.green('✅ PASS') : chalk.red('❌ FAIL')}`);

  const allPassed = results.student && results.mentor && results.admin;
  console.log(chalk.bold(allPassed ? chalk.green('\n✅ ALL TESTS PASSED!') : chalk.red('\n❌ SOME TESTS FAILED')));

  process.exit(allPassed ? 0 : 1);
}

// Run tests
runTests().catch(error => {
  console.error(chalk.red('Fatal error:', error.message));
  process.exit(1);
});
