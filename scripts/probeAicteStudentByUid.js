require('dotenv').config();
const axios = require('axios');

const username = process.env.AICTE_STUDENT_BY_UID_USERNAME || 'internshipapistudent';
const password = process.env.AICTE_STUDENT_BY_UID_PASSWORD || 'Sinternship$2024api';
const url = process.env.AICTE_STUDENT_BY_UID_URL || 'https://internship.aicte-india.org/api/apiGetStudentByUid.php';
const auth = Buffer.from(`${username}:${password}`).toString('base64');
const studentUid = process.argv[2] || 'test';

(async () => {
  for (const method of ['post-json', 'post-form', 'get']) {
    try {
      let response;
      if (method === 'post-json') {
        response = await axios.post(url, { student_uid: studentUid }, {
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
          timeout: 20000,
          validateStatus: () => true,
        });
      } else if (method === 'post-form') {
        response = await axios.post(url, new URLSearchParams({ student_uid: studentUid }).toString(), {
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 20000,
          validateStatus: () => true,
        });
      } else {
        response = await axios.get(url, {
          params: { student_uid: studentUid },
          headers: { Authorization: `Basic ${auth}` },
          timeout: 20000,
          validateStatus: () => true,
        });
      }
      console.log(method, response.status, JSON.stringify(response.data).slice(0, 800));
    } catch (error) {
      console.log(method, 'error', error.message);
    }
  }
})();
