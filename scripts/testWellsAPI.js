/**
 * Test Wells API to check response structure
 */

const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testWellsAPI() {
  try {
    // Login as student
    const loginResponse = await axios.post(`${API_BASE}/auth/login`, {
      email: 'student@test.com',
      password: 'password123'
    });

    const cookies = loginResponse.headers['set-cookie']
      .map(c => c.split(';')[0])
      .join('; ');

    console.log('✅ Logged in as student\n');

    // Get wells
    const wellsResponse = await axios.get(`${API_BASE}/wells`, {
      headers: { 'Cookie': cookies },
      params: { limit: 100, page: 1 }
    });

    console.log('📊 Wells API Response Structure:');
    console.log('================================\n');
    
    console.log('Response data keys:', Object.keys(wellsResponse.data));
    console.log('\nFull Response:', JSON.stringify(wellsResponse.data, null, 2));
    
    if (wellsResponse.data.data) {
      console.log('\n✅ response.data.data exists');
      console.log('Type:', Array.isArray(wellsResponse.data.data) ? 'Array' : typeof wellsResponse.data.data);
      if (Array.isArray(wellsResponse.data.data)) {
        console.log('Length:', wellsResponse.data.data.length);
        if (wellsResponse.data.data.length > 0) {
          console.log('\nFirst well object keys:', Object.keys(wellsResponse.data.data[0]));
          console.log('\nFirst well sample:');
          const well = wellsResponse.data.data[0];
          console.log({
            _id: well._id,
            address: well.address?.substring(0, 50),
            mentorApprovalStatus: well.mentorApprovalStatus,
            status: well.status,
            wellType: well.wellType
          });
        }
      }
    }

    if (wellsResponse.data.pagination) {
      console.log('\n📄 Pagination:', wellsResponse.data.pagination);
    }

  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
  }
}

testWellsAPI();
