#!/usr/bin/env node
/**
 * NVIDIA API Test Script
 * Tests the NVIDIA vision model API for well image analysis
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Configuration
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY || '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';
const NVIDIA_INVOKE_URL = process.env.NVIDIA_INVOKE_URL || 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_MODEL = process.env.NVIDIA_MODEL || 'qwen/qwen3.5-122b-a10b';

/**
 * Convert image file to base64
 */
function imageToBase64(imagePath) {
  try {
    const imageBuffer = fs.readFileSync(imagePath);
    return imageBuffer.toString('base64');
  } catch (error) {
    throw new Error(`Failed to read image: ${error.message}`);
  }
}

/**
 * Call NVIDIA API to analyze well image
 */
async function analyzeWellImage(imagePath) {
  console.log('\n🔍 Analyzing image with NVIDIA API...');
  console.log(`📁 Image: ${path.basename(imagePath)}`);
  console.log(`🤖 Model: ${NVIDIA_MODEL}`);
  
  try {
    // Convert image to base64
    const imageBase64 = imageToBase64(imagePath);
    console.log(`✅ Image loaded (${(imageBase64.length / 1024).toFixed(2)} KB base64)`);

    // Prepare request
    const headers = {
      'Authorization': `Bearer ${NVIDIA_API_KEY}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };

    const prompt = `You are validating field photos for water-well documentation. 
Task 1: decide if image is a real water well opening (top view/deep shaft). 
Reject cups, mugs, bowls, buckets, roads, cars, bikes, people, electronics, indoor items, unclear scenes. 
Task 2: if is_well=true, estimate depth and water level in meters. 
Return ONLY strict JSON with keys: 
is_well (boolean), confidence (0-100), detected_object (string), reason (short), 
depth_meters (number), water_level_meters (number), 
depth_range (array [min,max]), water_level_range (array [min,max]), 
confidence_depth (0-100), confidence_water_level (0-100), well_type (dug|bore|unknown).`;

    const payload = {
      model: NVIDIA_MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { 
              type: 'image_url', 
              image_url: { url: `data:image/jpeg;base64,${imageBase64}` }
            }
          ]
        }
      ],
      max_tokens: 512,
      temperature: 0.1,
      top_p: 0.9,
      stream: false
    };

    console.log('\n📤 Sending request to NVIDIA API...');
    const startTime = Date.now();

    const response = await axios.post(NVIDIA_INVOKE_URL, payload, { 
      headers,
      timeout: 35000 // 35 second timeout
    });

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`✅ Response received in ${duration}s`);

    // Parse response
    const data = response.data;
    const choice = (data.choices || [])[0];
    const message = choice?.message || {};
    let content = message.content || '';

    // Handle array content
    if (Array.isArray(content)) {
      content = content
        .filter(part => part.type === 'text')
        .map(part => part.text)
        .join('\n');
    }

    console.log('\n📋 Raw Response:');
    console.log(content);

    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      
      console.log('\n✨ Parsed Result:');
      console.log(JSON.stringify(result, null, 2));

      // Display summary
      console.log('\n📊 Summary:');
      console.log(`   Is Well: ${result.is_well ? '✅ YES' : '❌ NO'}`);
      console.log(`   Confidence: ${result.confidence}%`);
      console.log(`   Detected Object: ${result.detected_object}`);
      console.log(`   Reason: ${result.reason}`);
      
      if (result.is_well) {
        console.log(`   Depth: ${result.depth_meters}m (range: ${result.depth_range?.join('-')}m)`);
        console.log(`   Water Level: ${result.water_level_meters}m (range: ${result.water_level_range?.join('-')}m)`);
        console.log(`   Well Type: ${result.well_type}`);
        console.log(`   Depth Confidence: ${result.confidence_depth}%`);
        console.log(`   Water Level Confidence: ${result.confidence_water_level}%`);
      }

      return result;
    } else {
      console.log('⚠️  Could not extract JSON from response');
      return null;
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    
    if (error.response) {
      console.error(`   HTTP Status: ${error.response.status}`);
      console.error(`   Response: ${JSON.stringify(error.response.data, null, 2)}`);
    }
    
    throw error;
  }
}

/**
 * Test with multiple images
 */
async function testMultipleImages(imagePaths) {
  console.log('🚀 NVIDIA API Well Analysis Test');
  console.log('='.repeat(50));
  
  const results = [];
  
  for (const imagePath of imagePaths) {
    try {
      const result = await analyzeWellImage(imagePath);
      results.push({ path: imagePath, result, success: true });
    } catch (error) {
      results.push({ path: imagePath, error: error.message, success: false });
    }
    
    // Add delay between requests to avoid rate limiting
    if (imagePaths.length > 1) {
      console.log('\n⏳ Waiting 2 seconds before next request...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  // Final summary
  console.log('\n' + '='.repeat(50));
  console.log('📈 Test Summary');
  console.log('='.repeat(50));
  
  const successful = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  const wellsDetected = results.filter(r => r.success && r.result?.is_well).length;
  
  console.log(`Total Images: ${results.length}`);
  console.log(`Successful: ${successful}`);
  console.log(`Failed: ${failed}`);
  console.log(`Wells Detected: ${wellsDetected}`);
  
  return results;
}

// Main execution
if (require.main === module) {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Usage: node test-nvidia-api.js <image1.jpg> [image2.jpg] [image3.jpg]');
    console.log('\nExample:');
    console.log('  node test-nvidia-api.js well_image.jpg');
    console.log('  node test-nvidia-api.js image1.jpg image2.jpg image3.jpg');
    process.exit(1);
  }
  
  // Verify images exist
  const validImages = args.filter(imagePath => {
    if (!fs.existsSync(imagePath)) {
      console.error(`❌ Image not found: ${imagePath}`);
      return false;
    }
    return true;
  });
  
  if (validImages.length === 0) {
    console.error('❌ No valid images provided');
    process.exit(1);
  }
  
  // Run test
  testMultipleImages(validImages)
    .then(() => {
      console.log('\n✅ Test completed successfully');
      process.exit(0);
    })
    .catch(error => {
      console.error('\n❌ Test failed:', error.message);
      process.exit(1);
    });
}

module.exports = { analyzeWellImage, testMultipleImages };
