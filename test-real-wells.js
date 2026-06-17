#!/usr/bin/env node

/**
 * REAL WELL IMAGES TEST
 * Tests Ollama verification with actual well images provided by user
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
  magenta: '\x1b[35m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function printSeparator() {
  console.log('='.repeat(80));
}

// Test images provided by user
const testImages = [
  "C:\\Users\\PrathamSharma\\Downloads\\wwel.jpg",
  "C:\\Users\\PrathamSharma\\Downloads\\wellllll.jpg",
  "C:\\Users\\PrathamSharma\\Downloads\\test (2).jpeg",
  "C:\\Users\\PrathamSharma\\Downloads\\test (3).jpeg",
  "C:\\Users\\PrathamSharma\\Downloads\\test (4).jpeg"
];

async function testSingleImage(imagePath, index, total) {
  const fileName = path.basename(imagePath);
  
  console.log('\n');
  printSeparator();
  log(`🖼️  IMAGE ${index}/${total}: ${fileName}`, 'bright');
  printSeparator();
  
  // Check if file exists
  if (!fs.existsSync(imagePath)) {
    log(`❌ File not found: ${imagePath}`, 'red');
    return {
      fileName,
      error: 'File not found',
      status: 'error'
    };
  }
  
  const fileSize = fs.statSync(imagePath).size;
  log(`📦 File Size: ${(fileSize / 1024).toFixed(2)} KB`, 'cyan');
  
  log('\n⏳ Analyzing image with Ollama AI...', 'yellow');
  log('   (This may take 15-30 seconds per image)', 'yellow');
  
  try {
    const startTime = Date.now();
    const result = await ollamaAIService.verifyWellImages([imagePath], {
      geolocation: {
        latitude: 28.6139,
        longitude: 77.2090
      }
    });
    const duration = Date.now() - startTime;
    
    log(`\n⏱️  Processing Time: ${(duration / 1000).toFixed(2)} seconds`, 'cyan');
    
    if (result.status === 'approved') {
      log('\n✅ RESULT: APPROVED AS WELL', 'green');
      log(`   🎯 Confidence: ${result.confidence}%`, 'green');
      log(`   📏 Estimated Depth: ${result.estimated_depth_meters || 'N/A'} meters`, 'cyan');
      log(`   💧 Water Level: ${result.water_level || 'N/A'}`, 'cyan');
      if (result.remarks) {
        log(`   💬 Remarks: ${result.remarks}`, 'cyan');
      }
    } else {
      log('\n❌ RESULT: REJECTED', 'red');
      log(`   🎯 Confidence: ${result.confidence}%`, 'yellow');
      log(`   ❌ Reason: ${result.reason}`, 'yellow');
      log(`   🔍 Detected: ${result.detected_object}`, 'yellow');
    }
    
    return {
      fileName,
      status: result.status,
      confidence: result.confidence,
      duration: duration / 1000,
      result
    };
    
  } catch (error) {
    log(`\n❌ ERROR: ${error.message}`, 'red');
    return {
      fileName,
      error: error.message,
      status: 'error'
    };
  }
}

async function runTests() {
  console.log('\n');
  printSeparator();
  log('🤖 OLLAMA AI WELL VERIFICATION - REAL IMAGES TEST', 'bright');
  printSeparator();
  
  // Test 1: Check Ollama availability
  log('\n📡 Checking Ollama Service...', 'cyan');
  try {
    const available = await ollamaAIService.isAvailable();
    if (!available) {
      log('❌ Ollama service is NOT AVAILABLE', 'red');
      log('   Please start Ollama: ollama serve', 'yellow');
      process.exit(1);
    }
    
    const health = await ollamaAIService.getHealthStatus();
    log('✅ Ollama service is AVAILABLE', 'green');
    log(`   Model: ${health.model}`, 'cyan');
    log(`   URL: ${health.url}`, 'cyan');
    log(`   Strict Mode: ${health.strict_mode}`, 'cyan');
    log(`   Min Confidence: ${health.min_confidence}%`, 'cyan');
    
  } catch (error) {
    log(`❌ Error: ${error.message}`, 'red');
    process.exit(1);
  }
  
  // Test 2: Verify all images
  log(`\n📸 Testing ${testImages.length} well images...`, 'cyan');
  
  const results = [];
  for (let i = 0; i < testImages.length; i++) {
    const result = await testSingleImage(testImages[i], i + 1, testImages.length);
    results.push(result);
  }
  
  // Summary
  console.log('\n\n');
  printSeparator();
  log('📊 TEST SUMMARY', 'bright');
  printSeparator();
  
  const approved = results.filter(r => r.status === 'approved');
  const rejected = results.filter(r => r.status === 'rejected');
  const errors = results.filter(r => r.status === 'error');
  
  log(`\n✅ Approved: ${approved.length}`, 'green');
  log(`❌ Rejected: ${rejected.length}`, 'red');
  log(`⚠️  Errors: ${errors.length}`, 'yellow');
  
  if (approved.length > 0) {
    log('\n✅ APPROVED IMAGES:', 'green');
    approved.forEach(r => {
      log(`   • ${r.fileName} (${r.confidence}% confidence, ${r.duration.toFixed(2)}s)`, 'green');
    });
  }
  
  if (rejected.length > 0) {
    log('\n❌ REJECTED IMAGES:', 'red');
    rejected.forEach(r => {
      log(`   • ${r.fileName} - ${r.result.reason}`, 'yellow');
    });
  }
  
  if (errors.length > 0) {
    log('\n⚠️  ERRORS:', 'yellow');
    errors.forEach(r => {
      log(`   • ${r.fileName} - ${r.error}`, 'yellow');
    });
  }
  
  // Calculate average processing time
  const validResults = results.filter(r => r.duration);
  if (validResults.length > 0) {
    const avgTime = validResults.reduce((sum, r) => sum + r.duration, 0) / validResults.length;
    log(`\n⏱️  Average Processing Time: ${avgTime.toFixed(2)} seconds`, 'cyan');
  }
  
  // Overall success rate
  const successRate = (approved.length / results.length) * 100;
  log(`\n📈 Approval Rate: ${successRate.toFixed(1)}%`, 'cyan');
  
  printSeparator();
  log('✅ ALL TESTS COMPLETED', 'green');
  printSeparator();
  console.log('\n');
}

// Run tests
runTests().catch(error => {
  log(`\n❌ Test suite failed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
