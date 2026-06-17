require('dotenv').config();
const axios = require('axios');

const AICTE_LOGIN_URL = process.env.AICTE_API_URL || 'https://internship.aicte-india.org/api/loginAuth/loginapi.php';
const AICTE_API_KEY = String(process.env.AICTE_API_KEY || 'i0Meh01I1wJHiVsIcgkEuDy0').trim()
  || 'i0Meh01I1wJHiVsIcgkEuDy0';
const AICTE_TIMEOUT_MS = Number(process.env.AICTE_TIMEOUT_MS || 20000);

(async () => {
  console.log('AICTE login health check');
  console.log(`URL: ${AICTE_LOGIN_URL}`);
  console.log(`API key set: ${AICTE_API_KEY ? 'yes' : 'NO - set AICTE_API_KEY in .env'}`);

  try {
    const response = await axios.post(
      AICTE_LOGIN_URL,
      { email: 'healthcheck@example.com', password: 'invalid-password' },
      {
        headers: {
          'x-api-key': AICTE_API_KEY,
          'Content-Type': 'application/json',
        },
        timeout: AICTE_TIMEOUT_MS,
        validateStatus: () => true,
      }
    );

    console.log(`HTTP status: ${response.status}`);
    console.log(`Response: ${JSON.stringify(response.data)}`);

    if (response.status === 403) {
      console.error('FAIL: AICTE rejected the API key (403). Fix AICTE_API_KEY on the server.');
      process.exit(1);
    }

    if (response.status >= 500) {
      console.error(`FAIL: AICTE upstream error (${response.status}).`);
      process.exit(1);
    }

    console.log('OK: AICTE login API is reachable from this server.');
  } catch (error) {
    console.error(`FAIL: ${error.code || error.message}`);
    if (error.response) {
      console.error(`HTTP status: ${error.response.status}`);
      console.error(`Body: ${JSON.stringify(error.response.data)}`);
    }
    process.exit(1);
  }
})();
