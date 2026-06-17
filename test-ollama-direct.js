#!/usr/bin/env node

/**
 * DIRECT OLLAMA API TEST
 * Tests Ollama API directly without service layer
 */

const axios = require('axios');
const fs = require('fs');

const imagePath = process.argv[2] || "C:\\Users\\PrathamSharma\\Downloads\\wwel.jpg";

async function testDirect() {
  console.log('\n🧪 DIRECT OLLAMA API TEST\n');
  
  // Check file
  if (!fs.existsSync(imagePath)) {
    console.log(`❌ File not found: ${imagePath}`);
    process.exit(1);
  }
  
  console.log(`📸 Image: ${imagePath}`);
  
  // Read and encode image
  const imageBuffer = fs.readFileSync(imagePath);
  const base64Image = imageBuffer.toString('base64');
  console.log(`📦 Image size: ${(imageBuffer.length / 1024).toFixed(2)} KB`);
  console.log(`📦 Base64 length: ${base64Image.length} chars`);
  
  // Simple prompt
  const prompt = `Is this image showing a water well? Answer with just YES or NO and explain briefly.`;
  
  console.log(`\n⏳ Calling Ollama API...`);
  console.log(`   Model: minicpm-v:latest`);
  console.log(`   Timeout: 5 minutes`);
  console.log(`   Please wait...\n`);
  
  const startTime = Date.now();
  
  try {
    const response = await axios.post(
      'http://localhost:11434/api/generate',
      {
        model: 'minicpm-v:latest',
        prompt: prompt,
        images: [base64Image],
        stream: false,
        options: {
          temperature: 0.0,
          num_predict: 200
        }
      },
      {
        timeout: 300000, // 5 minutes
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    
    const duration = (Date.now() - startTime) / 1000;
    
    console.log(`✅ SUCCESS!`);
    console.log(`⏱️  Time: ${duration.toFixed(2)} seconds`);
    console.log(`\n📝 Response:`);
    console.log(response.data.response);
    console.log(`\n✅ Test completed successfully!`);
    
  } catch (error) {
    const duration = (Date.now() - startTime) / 1000;
    console.log(`\n❌ ERROR after ${duration.toFixed(2)} seconds`);
    console.log(`   ${error.message}`);
    
    if (error.code === 'ECONNABORTED') {
      console.log(`\n⚠️  Request timed out. Possible reasons:`);
      console.log(`   1. Model is too large/slow`);
      console.log(`   2. Image is too large`);
      console.log(`   3. Ollama server is overloaded`);
      console.log(`\n💡 Try:`);
      console.log(`   - Use a smaller model: minicpm-v:latest`);
      console.log(`   - Reduce image size`);
      console.log(`   - Restart Ollama server`);
    }
    
    process.exit(1);
  }
}

testDirect();
