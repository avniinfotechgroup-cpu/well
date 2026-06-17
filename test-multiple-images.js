#!/usr/bin/env node

/**
 * TEST MULTIPLE IMAGES - Wells vs Non-Wells
 * Tests both well images and fake images (cups, etc.)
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
  magenta: '\x1b[35m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function printSeparator() {
  console.log('='.repeat(80));
}

// Test images - Wells and Non-Wells
const testImages = [
  // REAL WELLS (should be APPROVED)
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\wwel.jpg",
    expected: "APPROVED",
    description: "Real Well 1"
  },
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\wellllll.jpg",
    expected: "APPROVED",
    description: "Real Well 2"
  },
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\test (2).jpeg",
    expected: "APPROVED",
    description: "Real Well 3"
  },
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\test (3).jpeg",
    expected: "APPROVED",
    description: "Real Well 4"
  },
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\test (4).jpeg",
    expected: "APPROVED",
    description: "Real Well 5"
  },
  // FAKE IMAGES (should be REJECTED)
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\testingwell (1).jpg",
    expected: "REJECTED",
    description: "Test Image (possibly fake)"
  },
  {
    path: "C:\\Users\\PrathamSharma\\Downloads\\cuo.jpeg",
    expected: "REJECTED",
    description: "Cup Image (should reject)"
  }
];

async function testSingleImage(imageInfo, index, total) {
  const { path: imagePath, expected, description } = imageInfo;
  const fileName = path.basename(imagePath);
  
  console.log('\n');
  printSeparator();
  log(`🖼️  IMAGE ${index}/${total}: ${description}`, 'bright');
  log(`📁 File: ${fileName}`, 'cyan');
  log(`🎯 Expected: ${expected}`, expected === 'APPROVED' ? 'green' : 'red');
  printSeparator();
  
  // Check if file exists
  if (!fs.existsSync(imagePath)) {
    log(`❌ File not found: ${imagePath}`, 'red');
    return {
      fileName,
      description,
      expected,
      actual: 'ERROR',
      error: 'File not found',
      match: false
    };
  }
  
  const fileSize = fs.statSync(imagePath).size;
  log(`📦 File Size: ${(fileSize / 1024).toFixed(2)} KB`, 'cyan');
  
  log('\n⏳ Analyzing with Ollama AI...', 'yellow');
  log('   (This may take 10-15 minutes per image)', 'yellow');
  log('   Please be patient...', 'yellow');
  
  try {
    const startTime = Date.now();
    const result = await ollamaAIService.verifyWellImages([imagePath], {
      geolocation: {
        latitude: 28.6139,
        longitude: 77.2090
      }
    });
    const duration = Date.now() - startTime;
    
    log(`\n⏱️  Processing Time: ${(duration / 1000).toFixed(2)} seconds (${(duration / 60000).toFixed(2)} minutes)`, 'cyan');
    
    const actual = result.status.toUpperCase();
    const match = actual === expected;
    
    if (result.status === 'approved') {
      log('\n✅ RESULT: APPROVED AS WELL', match ? 'green' : 'yellow');
      log(`   🎯 Confidence: ${result.confidence}%`, 'green');
      log(`   📏 Estimated Depth: ${result.estimated_depth_meters || 'N/A'} meters`, 'cyan');
      log(`   💧 Water Level: ${result.water_level || 'N/A'}`, 'cyan');
      if (result.remarks) {
        log(`   💬 Remarks: ${result.remarks}`, 'cyan');
      }
    } else {
      log('\n❌ RESULT: REJECTED', match ? 'green' : 'yellow');
      log(`   🎯 Confidence: ${result.confidence}%`, 'yellow');
      log(`   ❌ Reason: ${result.reason}`, 'yellow');
      log(`   🔍 Detected: ${result.detected_object}`, 'yellow');
    }
    
    // Check if result matches expectation
    if (match) {
      log(`\n✅ TEST PASSED: Result matches expectation (${expected})`, 'green');
    } else {
      log(`\n⚠️  TEST FAILED: Expected ${expected} but got ${actual}`, 'red');
    }
    
    return {
      fileName,
      description,
      expected,
      actual,
      match,
      confidence: result.confidence,
      duration: duration / 1000,
      result
    };
    
  } catch (error) {
    log(`\n❌ ERROR: ${error.message}`, 'red');
    return {
      fileName,
      description,
      expected,
      actual: 'ERROR',
      error: error.message,
      match: false
    };
  }
}

async function runTests() {
  console.log('\n');
  printSeparator();
  log('🤖 OLLAMA AI WELL VERIFICATION - COMPREHENSIVE TEST', 'bright');
  log('Testing both REAL WELLS and FAKE IMAGES', 'cyan');
  printSeparator();
  
  // Check Ollama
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
  
  // Test all images
  log(`\n📸 Testing ${testImages.length} images...`, 'cyan');
  log(`   ${testImages.filter(i => i.expected === 'APPROVED').length} expected WELLS`, 'green');
  log(`   ${testImages.filter(i => i.expected === 'REJECTED').length} expected FAKE/NON-WELLS`, 'red');
  
  const results = [];
  for (let i = 0; i < testImages.length; i++) {
    const result = await testSingleImage(testImages[i], i + 1, testImages.length);
    results.push(result);
  }
  
  // Summary
  console.log('\n\n');
  printSeparator();
  log('📊 COMPREHENSIVE TEST SUMMARY', 'bright');
  printSeparator();
  
  const passed = results.filter(r => r.match);
  const failed = results.filter(r => !r.match);
  const errors = results.filter(r => r.actual === 'ERROR');
  
  const approved = results.filter(r => r.actual === 'APPROVED');
  const rejected = results.filter(r => r.actual === 'REJECTED');
  
  log(`\n📈 Overall Results:`, 'cyan');
  log(`   ✅ Tests Passed: ${passed.length}/${results.length}`, 'green');
  log(`   ❌ Tests Failed: ${failed.length}/${results.length}`, failed.length > 0 ? 'red' : 'green');
  log(`   ⚠️  Errors: ${errors.length}/${results.length}`, errors.length > 0 ? 'yellow' : 'green');
  
  log(`\n📊 AI Decisions:`, 'cyan');
  log(`   ✅ Approved: ${approved.length}`, 'green');
  log(`   ❌ Rejected: ${rejected.length}`, 'red');
  
  // Accuracy
  const accuracy = (passed.length / results.length) * 100;
  log(`\n🎯 Accuracy: ${accuracy.toFixed(1)}%`, accuracy >= 80 ? 'green' : 'yellow');
  
  // Detailed results
  if (passed.length > 0) {
    log('\n✅ PASSED TESTS:', 'green');
    passed.forEach(r => {
      log(`   • ${r.description} - ${r.actual} (${r.confidence}%)`, 'green');
    });
  }
  
  if (failed.length > 0) {
    log('\n❌ FAILED TESTS:', 'red');
    failed.forEach(r => {
      log(`   • ${r.description}`, 'red');
      log(`     Expected: ${r.expected}, Got: ${r.actual}`, 'yellow');
      if (r.confidence) {
        log(`     Confidence: ${r.confidence}%`, 'yellow');
      }
    });
  }
  
  if (errors.length > 0) {
    log('\n⚠️  ERRORS:', 'yellow');
    errors.forEach(r => {
      log(`   • ${r.description} - ${r.error}`, 'yellow');
    });
  }
  
  // Processing time stats
  const validResults = results.filter(r => r.duration);
  if (validResults.length > 0) {
    const totalTime = validResults.reduce((sum, r) => sum + r.duration, 0);
    const avgTime = totalTime / validResults.length;
    log(`\n⏱️  Processing Time:`, 'cyan');
    log(`   Total: ${(totalTime / 60).toFixed(2)} minutes`, 'cyan');
    log(`   Average: ${(avgTime / 60).toFixed(2)} minutes per image`, 'cyan');
  }
  
  printSeparator();
  if (accuracy >= 80) {
    log('✅ TEST SUITE PASSED - System is working correctly!', 'green');
  } else {
    log('⚠️  TEST SUITE NEEDS IMPROVEMENT - Some tests failed', 'yellow');
  }
  printSeparator();
  console.log('\n');
}

// Run tests
runTests().catch(error => {
  log(`\n❌ Test suite failed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
