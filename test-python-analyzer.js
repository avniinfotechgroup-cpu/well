#!/usr/bin/env node
/**
 * Test Python Well Analyzer
 * Quick test to verify Python script integration
 */

const pythonAnalyzer = require('./services/pythonWellAnalyzer');
const path = require('path');

// ANSI colors
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(msg, color = 'reset') {
  console.log(`${colors[color]}${msg}${colors.reset}`);
}

async function testPythonAnalyzer() {
  console.log('\n' + '='.repeat(80));
  log('🐍 PYTHON WELL ANALYZER TEST', 'bright');
  console.log('='.repeat(80) + '\n');

  // Test 1: Check availability
  log('TEST 1: Checking Python environment...', 'cyan');
  try {
    const available = await pythonAnalyzer.isAvailable();
    if (available) {
      log('✅ Python analyzer is AVAILABLE', 'green');
      
      const health = await pythonAnalyzer.getHealthStatus();
      log(`   Python: ${health.pythonVersion}`, 'cyan');
      log(`   Script: ${health.scriptPath}`, 'cyan');
      log(`   Method: ${health.method}`, 'cyan');
      log(`   Timeout: ${health.timeout}ms`, 'cyan');
    } else {
      log('❌ Python analyzer is NOT AVAILABLE', 'red');
      log('   Make sure Python 3 and OpenCV are installed:', 'yellow');
      log('   pip install opencv-python numpy', 'yellow');
      process.exit(1);
    }
  } catch (error) {
    log(`❌ Error checking availability: ${error.message}`, 'red');
    process.exit(1);
  }

  // Test 2: Find test images
  log('\nTEST 2: Looking for test images...', 'cyan');
  
  // Common test image locations
  const testImagePaths = [
    'test.jpg',
    'test-images/well1.jpg',
    'uploads/test-well.jpg',
    'public/uploads/test.jpg'
  ];

  let testImage = null;
  for (const imgPath of testImagePaths) {
    const fs = require('fs');
    if (fs.existsSync(imgPath)) {
      testImage = path.resolve(imgPath);
      log(`✅ Found test image: ${imgPath}`, 'green');
      break;
    }
  }

  if (!testImage) {
    log('⚠️  No test images found', 'yellow');
    log('   Searched in:', 'yellow');
    testImagePaths.forEach(p => log(`   - ${p}`, 'yellow'));
    log('\n   To test with your own image:', 'cyan');
    log('   node test-python-analyzer.js /path/to/well-image.jpg', 'cyan');
    
    // Check if image path provided as argument
    if (process.argv[2]) {
      testImage = path.resolve(process.argv[2]);
      log(`\n   Using provided image: ${testImage}`, 'green');
    } else {
      process.exit(0);
    }
  }

  // Test 3: Analyze image
  log('\nTEST 3: Analyzing well image...', 'cyan');
  log('   (This should be MUCH faster than Ollama!)', 'yellow');
  
  try {
    const startTime = Date.now();
    const result = await pythonAnalyzer.analyzeWellImages([testImage]);
    const duration = Date.now() - startTime;

    log(`✅ Analysis completed in ${duration}ms`, 'green');
    
    console.log('\n' + '-'.repeat(80));
    log('📊 RESULTS:', 'bright');
    console.log('-'.repeat(80));
    
    if (result.success) {
      log(`\n✅ Well Image Validated`, 'green');
      log(`\n📏 Measurements:`, 'cyan');
      log(`   Depth: ${result.depth}m (range: ${result.depthRange[0]}-${result.depthRange[1]}m)`, 'cyan');
      log(`   Water Level: ${result.waterLevel}m (range: ${result.waterLevelRange[0]}-${result.waterLevelRange[1]}m)`, 'cyan');
      
      log(`\n🎯 Confidence:`, 'cyan');
      log(`   Depth: ${result.confidenceDepth}%`, 'cyan');
      log(`   Water Level: ${result.confidenceWaterLevel}%`, 'cyan');
      log(`   Overall: ${result.overallAccuracy}%`, 'cyan');
      
      log(`\n🔍 Classification:`, 'cyan');
      log(`   Well Type: ${result.wellType}`, 'cyan');
      log(`   Method: ${result.analysisMethod}`, 'cyan');
      log(`   Version: ${result.estimatorVersion}`, 'cyan');
      
      log(`\n⏱️  Performance:`, 'cyan');
      log(`   Processing Time: ${result.processingTime}ms`, 'cyan');
      log(`   Images Analyzed: ${result.imagesAnalyzed}`, 'cyan');
      
      if (result.perImageResults && result.perImageResults.length > 0) {
        log(`\n📸 Per-Image Details:`, 'cyan');
        result.perImageResults.forEach((img, idx) => {
          log(`   Image ${idx + 1}:`, 'cyan');
          log(`     Quality: ${img.imageQuality}%`, 'cyan');
          log(`     Water Visible: ${img.waterVisible ? 'Yes' : 'No'}`, 'cyan');
        });
      }
      
      if (result.accuracyNote) {
        log(`\n📝 Note:`, 'yellow');
        log(`   ${result.accuracyNote}`, 'yellow');
      }
      
    } else {
      log(`\n❌ Analysis Failed`, 'red');
      log(`   Error: ${result.error}`, 'red');
      log(`   Message: ${result.message}`, 'yellow');
    }
    
    console.log('\n' + '='.repeat(80));
    log('✅ TEST COMPLETE', 'green');
    console.log('='.repeat(80) + '\n');
    
  } catch (error) {
    log(`\n❌ Analysis failed: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

// Run test
testPythonAnalyzer().catch(error => {
  log(`\n❌ Test failed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
