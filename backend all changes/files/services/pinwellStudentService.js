const https = require('https');

const PINWELL_STUDENTS_URL = 'https://internship.aicte-india.org/api/pinwell/apiGetPinWellStudent.php';
const PINWELL_USERNAME = process.env.PINWELL_STUDENTS_USERNAME || 'studentsPinwell';
const PINWELL_PASSWORD = process.env.PINWELL_STUDENTS_PASSWORD || 'Student#PinWell26';
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 30000;

let cachedPayload = null;
let cachedAt = 0;

const normalizeStudent = (student = {}) => {
  const pinwellStatus = String(student.pinwell_status ?? student.pin_well_status ?? '').trim();

  return {
    uid: String(student.uid || student.student_uid || '').trim(),
    student_first_name: String(student.student_first_name || '').trim(),
    student_middle_name: String(student.student_middle_name || '').trim(),
    student_last_name: String(student.student_last_name || '').trim(),
    student_email: String(student.student_email || '').trim(),
    account_status: String(student.account_status || '').trim(),
    institute_id: String(student.institute_id || '').trim(),
    institute_name: String(student.institute_name || '').trim(),
    institute_location: String(student.institute_location || '').trim(),
    student_highest_degree: String(student.student_highest_degree || '').trim(),
    student_course: String(student.student_course || '').trim(),
    student_stream: String(student.student_stream || '').trim(),
    student_college_status: String(student.student_college_status || '').trim(),
    pinwell_status: pinwellStatus,
  };
};

const fetchJsonWithBasicAuth = () => new Promise((resolve, reject) => {
  const authToken = Buffer.from(`${PINWELL_USERNAME}:${PINWELL_PASSWORD}`).toString('base64');
  const request = https.get(PINWELL_STUDENTS_URL, {
    headers: {
      Authorization: `Basic ${authToken}`,
      'Content-Type': 'application/json',
    },
    timeout: REQUEST_TIMEOUT_MS,
  }, (response) => {
    let body = '';

    response.setEncoding('utf8');
    response.on('data', (chunk) => {
      body += chunk;
    });
    response.on('end', () => {
      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        reject(new Error('PinWell student API returned invalid JSON'));
        return;
      }

      if (response.statusCode < 200 || response.statusCode >= 300 || payload.status === false) {
        reject(new Error(payload.message || `PinWell student API failed with status ${response.statusCode}`));
        return;
      }

      resolve(payload);
    });
  });

  request.on('timeout', () => {
    request.destroy(new Error('PinWell student API request timed out'));
  });
  request.on('error', reject);
});

const getPinwellStudents = async ({ forceRefresh = false } = {}) => {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && now - cachedAt < CACHE_TTL_MS) {
    return cachedPayload;
  }

  try {
    var payload = await fetchJsonWithBasicAuth();
  } catch (firstError) {
    try {
      var payload = await fetchJsonWithBasicAuth();
    } catch (secondError) {
      if (cachedPayload) {
        return { ...cachedPayload, isStale: true };
      }
      throw secondError || firstError;
    }
  }

  const studentDetails = Array.isArray(payload.studentDetails) ? payload.studentDetails : [];
  const students = studentDetails
    .map(normalizeStudent)
    .filter((student) => student.pinwell_status === '1');

  cachedPayload = {
    total: students.length,
    sourceTotal: Number(payload.total_records || studentDetails.length || students.length),
    students,
    fetchedAt: new Date().toISOString(),
  };
  cachedAt = now;

  return cachedPayload;
};

module.exports = {
  getPinwellStudents,
};
