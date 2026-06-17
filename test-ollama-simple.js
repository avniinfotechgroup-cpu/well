#!/usr/bin/env node

/**
 * SIMPLE OLLAMA TEST
 * Tests Ollama service with existing test.jpg file
 */

const ollamaAIService = require('./services/ollamaAIService');
const path = require('path');
const fs = require('fs');

// Colors for output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bright: '\x1b[1m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function testOllamaService() {
  console.log('\n' + '='.repeat(80));
  log('🤖 OLLAMA AI WELL VERIFICATION - SIMPLE TEST', 'bright');
  console.log('='.repeat(80) + '\n');

  // Test 1: Check Ollama availability
  log('TEST 1: Checking Ollama Service...', 'cyan');
  try {
    const available = await ollamaAIService.isAvailable();
    if (available) {
      log('✅ Ollama service is AVAILABLE', 'green');
      
      const health = await ollamaAIService.getHealthStatus();
      log(`   Model: ${health.model}`, 'cyan');
      log(`   URL: ${health.url}`, 'cyan');
      log(`   Strict Mode: ${health.strict_mode}`, 'cyan');
      log(`   Min Confidence: ${health.min_confidence}%`, 'cyan');
    } else {
      log('❌ Ollama service is NOT AVAILABLE', 'red');
      log('   Please start Ollama: ollama serve', 'yellow');
      process.exit(1);
    }
  } catch (error) {
    log(`❌ Error: ${error.message}`, 'red');
    process.exit(1);
  }

  // Test 2: Check if test.jpg exists
  log('\nTEST 2: Checking for test image...', 'cyan');
  const testImagePath = path.join(__dirname, 'test.jpg');
  
  if (!fs.existsSync(testImagePath)) {
    log('❌ test.jpg not found in project root', 'red');
    log('   Please add a test image as test.jpg', 'yellow');
    process.exit(1);
  }
  
  log('✅ Test image found: test.jpg', 'green');

  // Test 3: Verify the image
  log('\nTEST 3: Running AI Verification...', 'cyan');
  log('⏳ Processing image (this may take 15-30 seconds)...', 'yellow');
  
  try {
    const startTime = Date.now();
    const result = await ollamaAIService.verifyWellImages([testImagePath], {
      geolocation: {
        latitude: 28.6139,
        longitude: 77.2090
      }
    });
    const duration = Date.now() - startTime;

    console.log('\n' + '='.repeat(80));
    log('📊 VERIFICATION RESULT', 'bright');
    console.log('='.repeat(80));

    log(`\n⏱️  Processing Time: ${(duration / 1000).toFixed(2)} seconds`, 'cyan');
    log(`📊 Status: ${result.status}`, result.status === 'approved' ? 'green' : 'red');
    log(`🎯 Confidence: ${result.confidence}%`, 'cyan');

    if (result.status === 'approved') {
      log('\n✅ IMAGE APPROVED AS WELL', 'green');
      log(`📏 Estimated Depth: ${result.estimated_depth_meters || 'N/A'} meters`, 'cyan');
      log(`💧 Water Level: ${result.water_level || 'N/A'}`, 'cyan');
      log(`💬 Remarks: ${result.remarks}`, 'cyan');
      
      if (result.metadata) {
        log(`\n📅 Analysis Date: ${result.metadata.analysis_timestamp}`, 'cyan');
        log(`🤖 Model Used: ${result.metadata.model_used}`, 'cyan');
      }
    } else {
      log('\n❌ IMAGE REJECTED', 'red');
      log(`❌ Reason: ${result.reason}`, 'yellow');
      log(`🔍 Detected Object: ${result.detected_object}`, 'yellow');
    }

    console.log('\n' + '='.repeat(80));
    log('✅ TEST COMPLETED SUCCESSFULLY', 'green');
    console.log('='.repeat(80) + '\n');

    // Show JSON response
    log('📄 Full JSON Response:', 'cyan');
    console.log(JSON.stringify(result, null, 2));

  } catch (error) {
    log(`\n❌ Verification failed: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

// Run test
testOllamaService().catch(error => {
  log(`\n❌ Test failed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
