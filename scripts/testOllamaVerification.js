#!/usr/bin/env node

/**
 * OLLAMA WELL VERIFICATION TEST SCRIPT
 * 
 * This script tests the Ollama AI well verification system
 * with various test images to validate accuracy and performance.
 */

const ollamaAIService = require('../services/ollamaAIService');
const path = require('path');
const fs = require('fs').promises;

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function header(message) {
  console.log('\n' + '='.repeat(80));
  log(message, 'bright');
  console.log('='.repeat(80) + '\n');
}

async function testOllamaAvailability() {
  header('TEST 1: Ollama Service Availability');
  
  try {
    const available = await ollamaAIService.isAvailable();
    
    if (available) {
      log('✅ Ollama service is AVAILABLE', 'green');
      
      const health = await ollamaAIService.getHealthStatus();
      log(`   Model: ${health.model}`, 'cyan');
      log(`   URL: ${health.url}`, 'cyan');
      log(`   Strict Mode: ${health.strict_mode}`, 'cyan');
      log(`   Min Confidence: ${health.min_confidence}%`, 'cyan');
      return true;
    } else {
      log('❌ Ollama service is NOT AVAILABLE', 'red');
      log('   Please start Ollama: ollama serve', 'yellow');
      return false;
    }
  } catch (error) {
    log(`❌ Error checking Ollama: ${error.message}`, 'red');
    return false;
  }
}

async function testImageVerification(imagePath, expectedResult) {
  const fileName = path.basename(imagePath);
  log(`\n🔍 Testing: ${fileName}`, 'cyan');
  
  try {
    // Check if file exists
    await fs.access(imagePath);
    
    const startTime = Date.now();
    const result = await ollamaAIService.verifyWellImages([imagePath]);
    const duration = Date.now() - startTime;
    
    log(`   ⏱️  Processing time: ${(duration / 1000).toFixed(2)}s`, 'blue');
    log(`   📊 Status: ${result.status}`, result.status === 'approved' ? 'green' : 'red');
    log(`   🎯 Confidence: ${result.confidence}%`, 'cyan');
    
    if (result.status === 'approved') {
      log(`   📏 Depth: ${result.estimated_depth_meters || 'N/A'}m`, 'cyan');
      log(`   💧 Water Level: ${result.water_level || 'N/A'}`, 'cyan');
      log(`   💬 Remarks: ${result.remarks}`, 'cyan');
    } else {
      log(`   ❌ Reason: ${result.reason}`, 'yellow');
      log(`   🔍 Detected: ${result.detected_object}`, 'yellow');
    }
    
    // Validate against expected result
    const passed = result.status === expectedResult;
    if (passed) {
      log(`   ✅ TEST PASSED (Expected: ${expectedResult})`, 'green');
    } else {
      log(`   ❌ TEST FAILED (Expected: ${expectedResult}, Got: ${result.status})`, 'red');
    }
    
    return { passed, duration, result };
    
  } catch (error) {
    if (error.code === 'ENOENT') {
      log(`   ⚠️  Image not found: ${imagePath}`, 'yellow');
      log(`   ℹ️  Skipping test...`, 'yellow');
      return { passed: null, duration: 0, result: null };
    }
    log(`   ❌ Error: ${error.message}`, 'red');
    return { passed: false, duration: 0, result: null };
  }
}

async function runTestSuite() {
  header('🤖 OLLAMA WELL VERIFICATION TEST SUITE');
  
  // Test 1: Service Availability
  const serviceAvailable = await testOllamaAvailability();
  
  if (!serviceAvailable) {
    log('\n❌ Cannot proceed with tests - Ollama service unavailable', 'red');
    log('   Please start Ollama and try again:', 'yellow');
    log('   $ ollama serve', 'cyan');
    process.exit(1);
  }
  
  // Test 2: Image Verification Tests
  header('TEST 2: Image Verification Accuracy');
  
  const testCases = [
    // Valid well images (should be APPROVED)
    {
      path: path.join(__dirname, '../test-images/well-1.jpg'),
      expected: 'approved',
      description: 'Clear well image'
    },
    {
      path: path.join(__dirname, '../test-images/well-2.jpg'),
      expected: 'approved',
      description: 'Well with visible water'
    },
    {
      path: path.join(__dirname, '../test-images/well-3.jpg'),
      expected: 'approved',
      description: 'Deep well structure'
    },
    
    // Invalid images (should be REJECTED)
    {
      path: path.join(__dirname, '../test-images/cup.jpg'),
      expected: 'rejected',
      description: 'Cup (should reject)'
    },
    {
      path: path.join(__dirname, '../test-images/bowl.jpg'),
      expected: 'rejected',
      description: 'Bowl (should reject)'
    },
    {
      path: path.join(__dirname, '../test-images/human.jpg'),
      expected: 'rejected',
      description: 'Human face (should reject)'
    },
    {
      path: path.join(__dirname, '../test-images/indoor.jpg'),
      expected: 'rejected',
      description: 'Indoor object (should reject)'
    },
  ];
  
  const results = [];
  let totalDuration = 0;
  
  for (const testCase of testCases) {
    log(`\n📝 ${testCase.description}`, 'bright');
    const result = await testImageVerification(testCase.path, testCase.expected);
    
    if (result.passed !== null) {
      results.push(result);
      totalDuration += result.duration;
    }
  }
  
  // Test Summary
  header('TEST SUMMARY');
  
  const validTests = results.filter(r => r.passed !== null);
  const passedTests = validTests.filter(r => r.passed);
  const failedTests = validTests.filter(r => !r.passed);
  
  log(`Total Tests: ${validTests.length}`, 'cyan');
  log(`Passed: ${passedTests.length}`, 'green');
  log(`Failed: ${failedTests.length}`, failedTests.length > 0 ? 'red' : 'green');
  log(`Success Rate: ${((passedTests.length / validTests.length) * 100).toFixed(1)}%`, 
    passedTests.length === validTests.length ? 'green' : 'yellow');
  log(`Average Processing Time: ${(totalDuration / validTests.length / 1000).toFixed(2)}s`, 'cyan');
  
  // Performance Analysis
  header('PERFORMANCE ANALYSIS');
  
  const approvedResults = results.filter(r => r.result?.status === 'approved');
  const rejectedResults = results.filter(r => r.result?.status === 'rejected');
  
  if (approvedResults.length > 0) {
    const avgApprovedTime = approvedResults.reduce((sum, r) => sum + r.duration, 0) / approvedResults.length;
    log(`Approved Images: ${approvedResults.length}`, 'green');
    log(`Avg Time: ${(avgApprovedTime / 1000).toFixed(2)}s`, 'cyan');
  }
  
  if (rejectedResults.length > 0) {
    const avgRejectedTime = rejectedResults.reduce((sum, r) => sum + r.duration, 0) / rejectedResults.length;
    log(`Rejected Images: ${rejectedResults.length}`, 'red');
    log(`Avg Time: ${(avgRejectedTime / 1000).toFixed(2)}s`, 'cyan');
  }
  
  // Recommendations
  header('RECOMMENDATIONS');
  
  const avgTime = totalDuration / validTests.length / 1000;
  
  if (avgTime > 30) {
    log('⚠️  Average processing time is high (>30s)', 'yellow');
    log('   Consider:', 'yellow');
    log('   - Using a smaller model (bakllava)', 'cyan');
    log('   - Enabling GPU acceleration', 'cyan');
    log('   - Reducing image resolution', 'cyan');
  } else if (avgTime > 15) {
    log('ℹ️  Processing time is acceptable (15-30s)', 'blue');
    log('   For better performance, consider GPU acceleration', 'cyan');
  } else {
    log('✅ Excellent processing time (<15s)', 'green');
  }
  
  if (failedTests.length > 0) {
    log('\n⚠️  Some tests failed', 'yellow');
    log('   Review the failed cases above', 'yellow');
    log('   Consider adjusting MIN_CONFIDENCE or STRICT_MODE', 'cyan');
  } else {
    log('\n✅ All tests passed!', 'green');
  }
  
  // Exit with appropriate code
  process.exit(failedTests.length > 0 ? 1 : 0);
}

// Test 3: Stress Test (Optional)
async function runStressTest() {
  header('TEST 3: Stress Test (10 concurrent requests)');
  
  const testImage = path.join(__dirname, '../test-images/well-1.jpg');
  
  try {
    await fs.access(testImage);
  } catch {
    log('⚠️  Test image not found, skipping stress test', 'yellow');
    return;
  }
  
  log('Starting 10 concurrent verification requests...', 'cyan');
  
  const startTime = Date.now();
  const promises = Array(10).fill(null).map(() => 
    ollamaAIService.verifyWellImages([testImage])
  );
  
  try {
    const results = await Promise.all(promises);
    const duration = Date.now() - startTime;
    
    const successful = results.filter(r => r.status === 'approved').length;
    
    log(`✅ Completed ${successful}/10 requests`, 'green');
    log(`⏱️  Total time: ${(duration / 1000).toFixed(2)}s`, 'cyan');
    log(`📊 Avg time per request: ${(duration / 10 / 1000).toFixed(2)}s`, 'cyan');
    
  } catch (error) {
    log(`❌ Stress test failed: ${error.message}`, 'red');
  }
}

// Main execution
async function main() {
  try {
    await runTestSuite();
    
    // Uncomment to run stress test
    // await runStressTest();
    
  } catch (error) {
    log(`\n❌ Test suite failed: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { testOllamaAvailability, testImageVerification };
