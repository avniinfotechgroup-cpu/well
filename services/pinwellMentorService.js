const http = require('http');
const https = require('https');
const { URL } = require('url');
const { buildPinwellCandidateUrls } = require('../utils/pinwellUrls');

const DEFAULT_PUBLIC_URL = 'https://internship.aicte-india.org/api/pinwell/apiGetPinWellMentor.php';
const PINWELL_USERNAME = 'mentorsPinwell';
const PINWELL_PASSWORD = 'Mentor#PinWell26';

const CACHE_TTL_MS = Number(process.env.PINWELL_MENTORS_CACHE_TTL_MS || 5 * 60 * 1000);
const REQUEST_TIMEOUT_MS = Number(process.env.PINWELL_MENTORS_TIMEOUT_MS || 45000);

const buildCandidateUrls = () =>
  buildPinwellCandidateUrls({
    internalEnvKey: 'PINWELL_MENTORS_INTERNAL_URL',
    publicEnvKey: 'PINWELL_MENTORS_URL',
    defaultPublicUrl: DEFAULT_PUBLIC_URL,
    loopbackPath: '/api/pinwell/apiGetPinWellMentor.php',
  });

let cachedPayload = null;
let cachedAt = 0;
let pendingRequest = null;

const pick = (source, keys, fallback = '') => {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim();
    }
  }
  return fallback;
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const normalizeMentor = (mentor = {}) => {
  const firstName = pick(mentor, ['mentor_first_name', 'teacher_first_name', 'first_name', 'firstname']);
  const middleName = pick(mentor, ['mentor_middle_name', 'teacher_middle_name', 'middle_name']);
  const lastName = pick(mentor, ['mentor_last_name', 'teacher_last_name', 'last_name', 'lastname']);
  const explicitName = pick(mentor, ['mentor_name', 'teacher_name', 'name', 'full_name']);
  const email = normalizeEmail(pick(mentor, [
    'mentor_email',
    'teacher_email',
    'email',
    'user_email',
  ]));
  const pinwellStatus = pick(mentor, ['pinwell_status', 'pin_well_status', 'mentor_pinwell_status']);
  const instPid = pick(mentor, ['inst_pid']);
  const fallbackPid = pick(mentor, ['institute_pid', 'pid', 'institute_id', 'institution_id', 'inst_id', 'college_id']);

  return {
    uid: pick(mentor, ['uid', 'mentor_uid', 'teacher_uid', 'id', 'mentor_id']),
    name: explicitName || [firstName, middleName, lastName].filter(Boolean).join(' '),
    firstName,
    middleName,
    lastName,
    email,
    phone: pick(mentor, ['mentor_contact', 'teacher_contact', 'mentor_mobile', 'mobile', 'phone', 'contact']),
    account_status: pick(mentor, ['account_status', 'mentor_status', 'teacher_status', 'status']),
    pinwell_status: pinwellStatus,
    inst_pid: instPid || fallbackPid,
    institute_id: pick(mentor, ['institute_id', 'institution_id', 'inst_id', 'college_id']) || instPid,
    institute_name: pick(mentor, [
      'institute_name',
      'institution_name',
      'inst_name',
      'mentor_institute_name',
      'teacher_institute_name',
      'college_name',
    ]),
    institute_location: pick(mentor, ['institute_location', 'institution_location', 'inst_location']),
    city: pick(mentor, ['mentor_city', 'teacher_city', 'inst_city', 'city']),
    state: pick(mentor, ['mentor_state', 'teacher_state', 'inst_state', 'state']),
    raw: mentor,
  };
};

const extractRows = (payload = {}) => {
  const candidates = [
    payload.mentorDetails,
    payload.teacherDetails,
    payload.mentors,
    payload.teachers,
    payload.data,
    payload.records,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
};

const fetchJsonWithBasicAuth = (targetUrl) => new Promise((resolve, reject) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    reject(new Error(`Invalid PinWell mentor API URL: ${targetUrl}`));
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
        reject(new Error(`PinWell mentor API returned invalid JSON from ${parsedUrl.hostname} (${response.statusCode}): ${preview}`));
        return;
      }

      if (response.statusCode < 200 || response.statusCode >= 300 || payload.status === false) {
        reject(new Error(payload.message || `PinWell mentor API failed (${parsedUrl.hostname}) with status ${response.statusCode}`));
        return;
      }

      resolve(payload);
    });
  });

  request.on('timeout', () => {
    request.destroy(new Error(`PinWell mentor API request timed out (${parsedUrl.hostname})`));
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
      console.warn(`[PinWell mentors] fetch failed for ${url}:`, error.message);
    }
  }

  throw new Error(errors.join(' | ') || 'PinWell mentor API unavailable');
};

const getPinwellMentors = async ({ forceRefresh = false } = {}) => {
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

    const mentorDetails = extractRows(payload);
    const mentors = mentorDetails
      .map(normalizeMentor)
      .filter((mentor) => {
        if (!mentor.email) return false;
        return !mentor.pinwell_status || mentor.pinwell_status === '1';
      });

    cachedPayload = {
      total: mentors.length,
      sourceTotal: Number(payload.total_records || mentorDetails.length || mentors.length),
      mentors,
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

const findPinwellMentorByEmail = async (email, options = {}) => {
  const normalizedEmail = normalizeEmail(email);
  const payload = await getPinwellMentors(options);
  return payload.mentors.find((mentor) => mentor.email === normalizedEmail) || null;
};

module.exports = {
  getPinwellMentors,
  findPinwellMentorByEmail,
};
