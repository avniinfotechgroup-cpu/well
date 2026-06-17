#!/usr/bin/env node
/**
 * Test script for Python Well Analyzer Service
 * 
 * Usage:
 *   node scripts/testWellAnalyzer.js path/to/image.jpg
 */

const wellAnalyzerService = require('../services/wellAnalyzerService');
const path = require('path');

async function testWellAnalyzer() {
  console.log('🧪 Testing Python Well Analyzer Service\n');

  // Check if image path provided
  const imagePath = process.argv[2];
  if (!imagePath) {
    console.error('❌ Error: Please provide an image path');
    console.log('Usage: node scripts/testWellAnalyzer.js path/to/image.jpg');
    process.exit(1);
  }

  const absolutePath = path.resolve(imagePath);
  console.log(`📸 Testing with image: ${absolutePath}\n`);

  try {
    // 1. Check service availability
    console.log('1️⃣ Checking Python availability...');
    const available = await wellAnalyzerService.isAvailable();
    
    if (!available) {
      console.error('❌ Python is not available');
      console.log('\n💡 Install Python:');
      console.log('   - Windows: Download from python.org');
      console.log('   - Linux: sudo apt-get install python3');
      console.log('   - macOS: brew install python3');
      process.exit(1);
    }
    console.log('✅ Python is available\n');

    // 2. Get health status
    console.log('2️⃣ Checking service health...');
    const health = await wellAnalyzerService.getHealthStatus();
    console.log('Health Status:', JSON.stringify(health, null, 2));
    console.log('');

    // 3. Analyze the image
    console.log('3️⃣ Analyzing well image...');
    console.log('⏳ This may take 5-30 seconds...\n');
    
    const startTime = Date.now();
    const result = await wellAnalyzerService.verifyWellImages([absolutePath], {
      geolocation: {
        latitude: 22.688,
        longitude: 77.856
      }
    });
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log(`⏱️  Analysis completed in ${duration} seconds\n`);

    // 4. Display results
    console.log('📊 RESULTS:');
    console.log('═══════════════════════════════════════════════════════\n');

    if (result.status === 'rejected') {
      console.log('❌ REJECTED');
      console.log(`Reason: ${result.reason}`);
      console.log(`Detected Object: ${result.detected_object}`);
      console.log(`Confidence: ${result.confidence}%`);
    } else {
      console.log('✅ APPROVED - This is a well!');
      console.log('');
      console.log(`📏 Estimated Depth: ${result.estimated_depth_meters}m`);
      if (result.depth_range) {
        console.log(`   Range: ${result.depth_range.min}m - ${result.depth_range.max}m`);
      }
      console.log(`   Confidence: ${result.confidence_depth}%`);
      console.log('');
      console.log(`💧 Water Level: ${result.water_level} (${result.water_level_meters}m)`);
      if (result.water_level_range) {
        console.log(`   Range: ${result.water_level_range.min}m - ${result.water_level_range.max}m`);
      }
      console.log(`   Confidence: ${result.confidence_water}%`);
      console.log('');
      console.log(`🎯 Overall Accuracy: ${result.confidence}%`);
      console.log(`🏗️  Well Type: ${result.well_type}`);
      console.log('');
      console.log(`📝 Remarks: ${result.remarks}`);
    }

    console.log('\n═══════════════════════════════════════════════════════');
    console.log('\n✅ Test completed successfully!');

  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    console.error('\nFull error:', error);
    
    if (error.message.includes('Python')) {
      console.log('\n💡 Make sure Python is installed and in your PATH');
      console.log('   Run: python --version');
    }
    
    if (error.message.includes('opencv') || error.message.includes('cv2')) {
      console.log('\n💡 Install Python dependencies:');
      console.log('   pip install -r requirements.txt');
    }
    
    process.exit(1);
  }
}

// Run the test
testWellAnalyzer();
