// Test the public state-stats endpoint
const axios = require('axios');

async function testEndpoint() {
  try {
    // Start the server first, then test
    const response = await axios.get('http://localhost:5001/api/public/state-stats');

    console.log('\n=== API Response ===\n');
    console.log(JSON.stringify(response.data, null, 2));

  } catch (error) {
    console.error('Error:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testEndpoint();