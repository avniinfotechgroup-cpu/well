#!/usr/bin/env node

/**
 * QUICK TEST - Well vs Cup
 * Tests one well image and one cup image to verify rejection logic
 */

const ollamaAIService = require('./services/ollamaAIService');
const path = require('path');
const fs = require('fs');

// Colors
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

// Test images
const testImages = [
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\wwel.jpg",
    expected: "APPROVED",
    description: "Real Well (should APPROVE)"
  },
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\cuo.jpeg",
    expected: "REJECTED",
    description: "Cup Image (should REJECT)"
  }
];

async function testImage(imageInfo) {
  const { path: imagePath, expected, description } = imageInfo;
  const fileName = path.basename(imagePath);
  
  console.log('\n' + '='.repeat(80));
  log(`🖼️  ${description}`, 'bright');
  log(`📁 ${fileName}`, 'cyan');
  console.log('='.repeat(80));
  
  if (!fs.existsSync(imagePath)) {
    log(`❌ File not found`, 'red');
    return { match: false, error: 'File not found' };
  }
  
  const fileSize = fs.statSync(imagePath).size;
  log(`📦 Size: ${(fileSize / 1024).toFixed(2)} KB`, 'cyan');
  
  log('\n⏳ Analyzing... (may take 10-15 minutes)', 'yellow');
  
  try {
    const startTime = Date.now();
    const result = await ollamaAIService.verifyWellImages([imagePath]);
    const duration = (Date.now() - startTime) / 1000;
    
    log(`⏱️  Time: ${(duration / 60).toFixed(2)} minutes`, 'cyan');
    
    const actual = result.status.toUpperCase();
    const match = actual === expected;
    
    if (result.status === 'approved') {
      log(`\n✅ APPROVED (${result.confidence}%)`, match ? 'green' : 'red');
      log(`   Depth: ${result.estimated_depth_meters || 'N/A'}m`, 'cyan');
      log(`   Water: ${result.water_level || 'N/A'}`, 'cyan');
    } else {
      log(`\n❌ REJECTED (${result.confidence}%)`, match ? 'green' : 'red');
      log(`   Reason: ${result.reason}`, 'yellow');
      log(`   Detected: ${result.detected_object}`, 'yellow');
    }
    
    if (match) {
      log(`\n✅ TEST PASSED ✅`, 'green');
    } else {
      log(`\n❌ TEST FAILED - Expected ${expected}, got ${actual}`, 'red');
    }
    
    return { match, actual, expected, result };
    
  } catch (error) {
    log(`\n❌ ERROR: ${error.message}`, 'red');
    return { match: false, error: error.message };
  }
}

async function run() {
  console.log('\n' + '='.repeat(80));
  log('🤖 QUICK TEST: Well vs Cup', 'bright');
  console.log('='.repeat(80));
  
  // Check Ollama
  log('\n📡 Checking Ollama...', 'cyan');
  const available = await ollamaAIService.isAvailable();
  if (!available) {
    log('❌ Ollama not available', 'red');
    process.exit(1);
  }
  
  const health = await ollamaAIService.getHealthStatus();
  log(`✅ Ollama ready (${health.model})`, 'green');
  
  // Test both images
  const results = [];
  for (const img of testImages) {
    const result = await testImage(img);
    results.push(result);
  }
  
  // Summary
  console.log('\n' + '='.repeat(80));
  log('📊 SUMMARY', 'bright');
  console.log('='.repeat(80));
  
  const passed = results.filter(r => r.match).length;
  const total = results.length;
  
  log(`\n✅ Passed: ${passed}/${total}`, passed === total ? 'green' : 'red');
  
  if (passed === total) {
    log('\n🎉 ALL TESTS PASSED! System is working correctly!', 'green');
  } else {
    log('\n⚠️  Some tests failed. Review results above.', 'yellow');
  }
  
  console.log('='.repeat(80) + '\n');
}

run().catch(error => {
  log(`\n❌ Test failed: ${error.message}`, 'red');
  process.exit(1);
});
