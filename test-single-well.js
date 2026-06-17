#!/usr/bin/env node

/**
 * SINGLE WELL IMAGE TEST
 * Tests one image at a time for debugging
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

// Get image path from command line or use first test image
const imagePath = process.argv[2] || "C:\\Users\\PrathamSharma\\Downloads\\wwel.jpg";

async function testImage() {
  console.log('\n' + '='.repeat(80));
  log('🤖 OLLAMA AI - SINGLE IMAGE TEST', 'bright');
  console.log('='.repeat(80) + '\n');
  
  // Check file
  if (!fs.existsSync(imagePath)) {
    log(`❌ File not found: ${imagePath}`, 'red');
    process.exit(1);
  }
  
  const fileName = path.basename(imagePath);
  const fileSize = fs.statSync(imagePath).size;
  
  log(`📸 Testing Image: ${fileName}`, 'cyan');
  log(`📦 File Size: ${(fileSize / 1024).toFixed(2)} KB`, 'cyan');
  
  // Check Ollama
  log('\n📡 Checking Ollama Service...', 'cyan');
  const available = await ollamaAIService.isAvailable();
  
  if (!available) {
    log('❌ Ollama service is NOT AVAILABLE', 'red');
    process.exit(1);
  }
  
  const health = await ollamaAIService.getHealthStatus();
  log('✅ Ollama is AVAILABLE', 'green');
  log(`   Model: ${health.model}`, 'cyan');
  log(`   Timeout: ${health.timeout || 300000}ms`, 'cyan');
  
  // Analyze
  log('\n⏳ Starting AI Analysis...', 'yellow');
  log('   This may take 2-5 minutes per image', 'yellow');
  log('   Please wait patiently...', 'yellow');
  
  const startTime = Date.now();
  
  try {
    const result = await ollamaAIService.verifyWellImages([imagePath], {
      geolocation: { latitude: 28.6139, longitude: 77.2090 }
    });
    
    const duration = (Date.now() - startTime) / 1000;
    
    console.log('\n' + '='.repeat(80));
    log('📊 RESULT', 'bright');
    console.log('='.repeat(80));
    
    log(`\n⏱️  Time: ${duration.toFixed(2)} seconds`, 'cyan');
    
    if (result.status === 'approved') {
      log('\n✅ APPROVED AS WELL', 'green');
      log(`   Confidence: ${result.confidence}%`, 'green');
      log(`   Depth: ${result.estimated_depth_meters || 'N/A'} meters`, 'cyan');
      log(`   Water Level: ${result.water_level || 'N/A'}`, 'cyan');
      log(`   Remarks: ${result.remarks || 'N/A'}`, 'cyan');
    } else {
      log('\n❌ REJECTED', 'red');
      log(`   Confidence: ${result.confidence}%`, 'yellow');
      log(`   Reason: ${result.reason}`, 'yellow');
      log(`   Detected: ${result.detected_object}`, 'yellow');
    }
    
    console.log('\n' + '='.repeat(80));
    log('📄 Full JSON Response:', 'cyan');
    console.log(JSON.stringify(result, null, 2));
    console.log('='.repeat(80) + '\n');
    
  } catch (error) {
    log(`\n❌ ERROR: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

testImage().catch(error => {
  log(`\n❌ Test failed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
