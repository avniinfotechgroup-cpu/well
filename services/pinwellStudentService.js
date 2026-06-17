const http = require('http');
const https = require('https');
const { URL } = require('url');
const { buildPinwellCandidateUrls } = require('../utils/pinwellUrls');

const DEFAULT_PUBLIC_URL = 'https://internship.aicte-india.org/api/pinwell/apiGetPinWellStudent.php';
const PINWELL_USERNAME = 'studentsPinwell';
const PINWELL_PASSWORD = 'Student#PinWell26';

const CACHE_TTL_MS = Number(process.env.PINWELL_STUDENTS_CACHE_TTL_MS || 15 * 60 * 1000);
const REQUEST_TIMEOUT_MS = Number(process.env.PINWELL_STUDENTS_TIMEOUT_MS || 30000);

const buildCandidateUrls = () =>
  buildPinwellCandidateUrls({
    internalEnvKey: 'PINWELL_STUDENTS_INTERNAL_URL',
    publicEnvKey: 'PINWELL_STUDENTS_URL',
    defaultPublicUrl: DEFAULT_PUBLIC_URL,
    loopbackPath: '/api/pinwell/apiGetPinWellStudent.php',
  });

let cachedPayload = null;
let cachedAt = 0;
let pendingRequest = null;

const normalizeStudent = (student = {}) => {
  const pinwellStatus = String(student.pinwell_status ?? student.pin_well_status ?? '').trim();

  return {
    uid: String(student.uid || student.student_uid || '').trim(),
    student_first_name: String(student.student_first_name || '').trim(),
    student_middle_name: String(student.student_middle_name || '').trim(),
    student_last_name: String(student.student_last_name || '').trim(),
    student_email: String(student.student_email || '').trim(),
    student_contact: String(student.student_contact || '').trim(),
    account_status: String(student.account_status || '').trim(),
    institute_id: String(student.institute_id || '').trim(),
    institute_name: String(student.institute_name || '').trim(),
    institute_location: String(student.institute_location || '').trim(),
    student_city: String(student.student_city || '').trim(),
    student_state: String(student.student_state || '').trim().toUpperCase(),
    student_highest_degree: String(student.student_highest_degree || '').trim(),
    student_course: String(student.student_course || '').trim(),
    student_stream: String(student.student_stream || '').trim(),
    student_college_status: String(student.student_college_status || '').trim(),
    pinwell_status: pinwellStatus,
  };
};

const fetchJsonWithBasicAuth = (targetUrl) => new Promise((resolve, reject) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    reject(new Error(`Invalid PinWell student API URL: ${targetUrl}`));
    return;
  }

  const transport = parsedUrl.protocol === 'http:' ? http : https;
  const authToken = Buffer.from(`${PINWELL_USERNAME}:${PINWELL_PASSWORD}`).toString('base64');

  const request = transport.get(parsedUrl, {
    headers: {
      Authorization: `Basic ${authToken}`,
      Accept: 'application/json',
      'User-Agent': 'well-management-api/1.0',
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
        const preview = body.slice(0, 120).replace(/\s+/g, ' ');
        reject(new Error(`PinWell student API returned invalid JSON from ${parsedUrl.hostname} (${response.statusCode}): ${preview}`));
        return;
      }

      if (response.statusCode < 200 || response.statusCode >= 300 || payload.status === false) {
        reject(new Error(payload.message || `PinWell student API failed (${parsedUrl.hostname}) with status ${response.statusCode}`));
        return;
      }

      resolve(payload);
    });
  });

  request.on('timeout', () => {
    request.destroy(new Error(`PinWell student API request timed out (${parsedUrl.hostname})`));
  });
  request.on('error', reject);
});

const fetchFromPinwellApi = async () => {
  const urls = buildCandidateUrls();
  const errors = [];

  for (const url of urls) {
    try {
      return await fetchJsonWithBasicAuth(url);
    } catch (error) {
      errors.push(`${url}: ${error.message}`);
      console.warn(`[PinWell students] fetch failed for ${url}:`, error.message);
    }
  }

  throw new Error(errors.join(' | ') || 'PinWell student API unavailable');
};

const getPinwellStudents = async ({ forceRefresh = false } = {}) => {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && now - cachedAt < CACHE_TTL_MS) {
    return cachedPayload;
  }

  if (pendingRequest && !forceRefresh) return pendingRequest;

  pendingRequest = (async () => {
    let payload;
    try {
      payload = await fetchFromPinwellApi();
    } catch (firstError) {
      try {
        payload = await fetchFromPinwellApi();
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
    cachedAt = Date.now();

    return cachedPayload;
  })();

  try {
    return await pendingRequest;
  } finally {
    pendingRequest = null;
  }
};

module.exports = {
  getPinwellStudents,
};
