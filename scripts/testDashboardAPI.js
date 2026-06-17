const axios = require('axios');

async function testDashboardAPI() {
  try {
    console.log('🔍 Testing Dashboard API...\n');

    // First, login to get auth token
    console.log('1. Logging in as student...');
    const loginResponse = await axios.post('http://localhost:5000/api/auth/login', {
      email: 'student@test.com',
      password: 'password123'
    }, {
      withCredentials: true
    });

    if (!loginResponse.data.success) {
      console.error('❌ Login failed:', loginResponse.data);
      return;
    }

    console.log('✅ Login successful');
    const cookies = loginResponse.headers['set-cookie'];
    const studentId = loginResponse.data.data.user._id;
    console.log('Student ID:', studentId);

    // Test dashboard API
    console.log('\n2. Fetching dashboard data...');
    const dashboardResponse = await axios.get(`http://localhost:5000/api/dashboard/student`, {
      headers: {
        Cookie: cookies ? cookies.join('; ') : ''
      },
      withCredentials: true
    });

    if (!dashboardResponse.data.success) {
      console.error('❌ Dashboard API failed:', dashboardResponse.data);
      return;
    }

    console.log('✅ Dashboard API successful\n');
    console.log('📊 Dashboard Data:');
    console.log(JSON.stringify(dashboardResponse.data.data, null, 2));

    // Test wells API
    console.log('\n3. Fetching wells data...');
    const wellsResponse = await axios.get('http://localhost:5000/api/wells', {
      headers: {
        Cookie: cookies ? cookies.join('; ') : ''
      },
      withCredentials: true
    });

    if (!wellsResponse.data.success) {
      console.error('❌ Wells API failed:', wellsResponse.data);
      return;
    }

    console.log('✅ Wells API successful');
    console.log(`📝 Wells Count: ${wellsResponse.data.data?.length || 0}`);
    console.log('Wells:', JSON.stringify(wellsResponse.data.data, null, 2));

  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Response:', JSON.stringify(error.response.data, null, 2));
    }
  }
}

testDashboardAPI();
