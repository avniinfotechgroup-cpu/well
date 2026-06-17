const axios = require('axios');
const { extractAicteStudentContact } = require('../utils/userProfileFields');

const AICTE_STUDENT_BY_UID_URL = process.env.AICTE_STUDENT_BY_UID_URL
  || 'https://internship.aicte-india.org/api/apiGetStudentByUid.php';
const AICTE_STUDENT_BY_UID_USERNAME = process.env.AICTE_STUDENT_BY_UID_USERNAME
  || process.env.AICTE_STUDENT_API_USERNAME
  || 'internshipapistudent';
const AICTE_STUDENT_BY_UID_PASSWORD = process.env.AICTE_STUDENT_BY_UID_PASSWORD
  || process.env.AICTE_STUDENT_API_PASSWORD
  || 'Sinternship$2024api';
const REQUEST_TIMEOUT_MS = Number(process.env.AICTE_STUDENT_BY_UID_TIMEOUT_MS || 30000);

const normalizeAicteStatus = (rawStatus) => (
  rawStatus === true || rawStatus === 'true' || rawStatus === 1 || rawStatus === '1'
);

const pickFirstValue = (...values) => {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
};

const extractStudentPayload = (payload = {}) => {
  if (payload.student_data && typeof payload.student_data === 'object') return payload.student_data;
  if (payload.student && typeof payload.student === 'object') return payload.student;
  if (payload.data && typeof payload.data === 'object') return payload.data;
  if (payload.studentDetails && typeof payload.studentDetails === 'object') return payload.studentDetails;
  return payload;
};

const normalizeStudentProfile = (raw = {}) => {
  const studentUid = pickFirstValue(raw.student_uid, raw.uid, raw.studentUid);
  const contact = extractAicteStudentContact(raw);
  const stateName = pickFirstValue(
    raw.state_name,
    raw.student_state,
    raw.state,
  );
  const districtName = pickFirstValue(
    raw.district_name,
    raw.student_district,
    raw.district,
    raw.student_city,
    raw.city,
  );
  const cityName = pickFirstValue(
    raw.student_city,
    raw.city,
    raw.district_name,
    raw.student_district,
    raw.district,
  );

  return {
    student_uid: studentUid,
    student_contact: contact,
    state_name: stateName ? stateName.toUpperCase() : '',
    district_name: districtName,
    student_city: cityName,
    student_state: stateName ? stateName.toUpperCase() : '',
    raw,
  };
};

const fetchStudentByUid = async (studentUid) => {
  const uid = String(studentUid || '').trim();
  if (!uid) {
    throw new Error('student_uid is required');
  }

  const authToken = Buffer.from(`${AICTE_STUDENT_BY_UID_USERNAME}:${AICTE_STUDENT_BY_UID_PASSWORD}`).toString('base64');
  const response = await axios.post(
    AICTE_STUDENT_BY_UID_URL,
    new URLSearchParams({ student_uid: uid }).toString(),
    {
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: REQUEST_TIMEOUT_MS,
      validateStatus: () => true,
    }
  );

  const payload = response.data || {};
  if (response.status < 200 || response.status >= 300) {
    throw new Error(payload.message || payload.error || `AICTE student API failed with HTTP ${response.status}`);
  }

  if (!normalizeAicteStatus(payload.status)) {
    throw new Error(payload.message || payload.error || 'Student not found in AICTE portal');
  }

  const studentData = extractStudentPayload(payload);
  const profile = normalizeStudentProfile(studentData);

  if (!profile.student_contact && !profile.state_name && !profile.district_name) {
    throw new Error(
      `AICTE student record returned no contact, state, or district data (uid: ${uid})`
    );
  }

  return profile;
};

const resolveStudentUid = (student = {}) => pickFirstValue(
  student.pinwellUid,
  student.aicteProfile?.student_uid,
  student.internshipId,
);

const buildUserUpdatesFromProfile = (profile = {}) => {
  const contact = pickFirstValue(profile.student_contact);
  const stateName = pickFirstValue(profile.state_name, profile.student_state);
  const districtName = pickFirstValue(profile.district_name, profile.student_city);
  const cityName = pickFirstValue(profile.student_city, profile.district_name);

  const updates = {
    aicteProfile: {},
  };

  if (profile.student_uid) updates.aicteProfile.student_uid = profile.student_uid;
  if (contact) {
    updates.aicteProfile.student_contact = contact;
    updates.profile = { phone: contact };
  }
  if (stateName) {
    updates.state = stateName.toUpperCase();
    updates.aicteProfile.student_state = stateName.toUpperCase();
  }
  if (cityName || districtName) {
    const resolvedCity = cityName || districtName;
    updates.city = resolvedCity;
    updates.aicteProfile.student_city = resolvedCity;
  }

  if (profile.student_uid) {
    updates.pinwellUid = profile.student_uid;
  }

  return updates;
};

module.exports = {
  fetchStudentByUid,
  normalizeStudentProfile,
  resolveStudentUid,
  buildUserUpdatesFromProfile,
};
