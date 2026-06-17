/**
 * Test Well Creation Flow
 * Tests the complete flow: login -> check wells limit -> create well
 */

const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const API_BASE = 'http://localhost:5000/api';

let studentCookie = '';

async function login() {
  console.log('🔐 Logging in as student...');
  try {
    const response = await axios.post(`${API_BASE}/auth/login`, {
      email: 'student@test.com',
      password: 'password123'
    });

    studentCookie = response.headers['set-cookie']
      .map(c => c.split(';')[0])
      .join('; ');

    console.log('✅ Login successful');
    console.log('User:', response.data.data.user);
    return response.data.data.user;
  } catch (error) {
    console.error('❌ Login failed:', error.response?.data || error.message);
    process.exit(1);
  }
}

async function checkWellsLimit(userId) {
  console.log('\n📊 Checking wells limit for user:', userId);
  try {
    const response = await axios.get(`${API_BASE}/wells/student/${userId}`, {
      headers: { 'Cookie': studentCookie }
    });

    console.log('✅ Wells data retrieved');
    console.log('Current wells:', response.data.data?.wells?.length || 0);
    console.log('Response structure:', Object.keys(response.data));
    return response.data;
  } catch (error) {
    console.error('❌ Check wells limit failed:', error.response?.data || error.message);
    return null;
  }
}

async function testMediaUpload() {
  console.log('\n📤 Testing media upload...');
  
  try {
    const formData = new FormData();
    
    // Create a simple test image (1x1 pixel PNG)
    const testImageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    
    formData.append('images', testImageBuffer, {
      filename: 'test.png',
      contentType: 'image/png'
    });

    console.log('Uploading test image...');
    const response = await axios.post(`${API_BASE}/media/upload`, formData, {
      headers: {
        ...formData.getHeaders(),
        'Cookie': studentCookie
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });

    console.log('✅ Media upload successful');
    console.log('Response:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('❌ Media upload failed:');
    console.error('Status:', error.response?.status);
    console.error('Message:', error.response?.data?.message || error.message);
    console.error('Details:', error.response?.data);
    return null;
  }
}

async function testWellCreation(userId, mediaData) {
  console.log('\n✏️ Testing well creation...');
  
  const wellPayload = {
    latitude: 28.6139,
    longitude: 77.2090,
    address: 'Test Well Address, New Delhi',
    state: 'Delhi',
    district: 'New Delhi',
    pincode: '110001',
    operationalStatus: 'functional',
    depth: 50.5,
    waterLevel: 25.3,
    wellType: 'bore',
    primaryUsage: 'domestic',
    ownership: 'private',
    riskIndicators: [],
    communityNotes: 'Test well submission',
    images: mediaData?.imageUrls || []
  };

  console.log('Payload:', JSON.stringify(wellPayload, null, 2));

  try {
    const response = await axios.post(`${API_BASE}/wells`, wellPayload, {
      headers: { 'Cookie': studentCookie }
    });

    console.log('✅ Well created successfully');
    console.log('Well ID:', response.data.data?.well?._id);
    return response.data;
  } catch (error) {
    console.error('❌ Well creation failed:');
    console.error('Status:', error.response?.status);
    console.error('Message:', error.response?.data?.message || error.message);
    console.error('Error details:', error.response?.data?.error);
    console.error('Validation:', error.response?.data?.details);
    return null;
  }
}

async function runTest() {
  console.log('🧪 TESTING WELL CREATION FLOW\n');
  console.log('='.repeat(50));

  // 1. Login
  const user = await login();

  // 2. Check wells limit
  await checkWellsLimit(user._id);

  // 3. Test media upload
  const mediaData = await testMediaUpload();

  // 4. Test well creation
  await testWellCreation(user._id, mediaData);

  console.log('\n' + '='.repeat(50));
  console.log('🏁 Test completed');
}

runTest().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
