const axios = require('axios');

// AICTE API Configuration
// Note: Trying different possible URLs
const AICTE_LOGIN_URL = 'https://internship.aicte-india.org/api/loginAuth/loginapi.php';
const AICTE_API_KEY = 'i0Meh01I1wJHiVsIcgkEuDy0';

// Test Credentials
const TEST_EMAIL = 'rumi@yopmail.com';
const TEST_PASSWORD = '123';

async function testAICTELogin() {
  console.log('🔍 Testing AICTE Login API...\n');
  console.log('📋 Configuration:');
  console.log(`   URL: ${AICTE_LOGIN_URL}`);
  console.log(`   API Key: ${AICTE_API_KEY}`);
  console.log(`   Email: ${TEST_EMAIL}`);
  console.log(`   Password: ${TEST_PASSWORD}\n`);
  console.log('─'.repeat(60));

  try {
    console.log('\n⏳ Sending request to AICTE API...\n');

    const response = await axios.post(
      AICTE_LOGIN_URL,
      {
        email: TEST_EMAIL,
        password: TEST_PASSWORD
      },
      {
        headers: {
          'x-api-key': AICTE_API_KEY,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      }
    );

    console.log('✅ API Response Received!\n');
    console.log('─'.repeat(60));
    console.log('📊 Response Status:', response.status);
    console.log('📊 Response Status Text:', response.statusText);
    console.log('\n📦 Response Data:');
    console.log(JSON.stringify(response.data, null, 2));
    console.log('─'.repeat(60));

    // Check if login was successful
    const rawStatus = response?.data?.status;
    const isSuccess = rawStatus === true || rawStatus === 'true' || rawStatus === 1 || rawStatus === '1';

    if (isSuccess) {
      console.log('\n✅ LOGIN SUCCESSFUL! 🎉\n');
      
      const studentData = response.data.student || response.data.data || {};
      console.log('👤 Student Information:');
      console.log(`   Name: ${studentData.student_first_name || ''} ${studentData.student_middle_name || ''} ${studentData.student_last_name || ''}`);
      console.log(`   Email: ${studentData.student_email || TEST_EMAIL}`);
      console.log(`   Contact: ${studentData.student_contact || 'N/A'}`);
      console.log(`   UID: ${studentData.student_uid || 'N/A'}`);
      console.log(`   Course: ${studentData.student_course || 'N/A'}`);
      console.log(`   Stream: ${studentData.student_stream || 'N/A'}`);
      console.log(`   Year: ${studentData.student_year || 'N/A'}`);
      console.log(`   Institute: ${studentData.institute_name || studentData.institution_name || 'N/A'}`);
      console.log(`   Institute ID: ${studentData.institute_id || 'N/A'}`);
      console.log(`   Location: ${studentData.institute_location || 'N/A'}`);
      console.log(`   City: ${studentData.student_city || 'N/A'}`);
      console.log(`   State: ${studentData.student_state || 'N/A'}`);
    } else {
      console.log('\n❌ LOGIN FAILED!\n');
      console.log('Message:', response.data.message || 'Invalid credentials');
    }

  } catch (error) {
    console.log('\n❌ ERROR OCCURRED!\n');
    console.log('─'.repeat(60));
    
    if (error.response) {
      // Server responded with error
      console.log('📊 Error Status:', error.response.status);
      console.log('📊 Error Status Text:', error.response.statusText);
      console.log('\n📦 Error Response:');
      console.log(JSON.stringify(error.response.data, null, 2));
    } else if (error.request) {
      // Request made but no response
      console.log('⚠️  No response received from server');
      console.log('Error:', error.message);
    } else {
      // Error in request setup
      console.log('⚠️  Error:', error.message);
    }
    
    console.log('─'.repeat(60));
  }
}

// Run the test
testAICTELogin();
