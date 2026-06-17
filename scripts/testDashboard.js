#!/usr/bin/env node

/**
 * Script to test dashboard functionality
 */

require('dotenv').config();
const mongoose = require('mongoose');
const dashboardService = require('../services/dashboardService');

async function testDashboard() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Test student dashboard
    const studentId = '6996e595a3df050a0c0b40bd'; // From the logs
    console.log(`🔍 Testing dashboard for student: ${studentId}`);

    const dashboard = await dashboardService.getStudentDashboard(studentId);
    console.log('✅ Dashboard data:', JSON.stringify(dashboard, null, 2));

  } catch (error) {
    console.error('❌ Dashboard test failed:', error);
    console.error('Stack trace:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
  }
}

testDashboard();