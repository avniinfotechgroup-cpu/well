const jwt = require('jsonwebtoken');
const axios = require('axios');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { MESSAGES } = require('../utils/constants');
const { findPinwellMentorByEmail } = require('./pinwellMentorService');
const { normalizeInstitutionId } = require('../utils/institutionId');
const { extractAicteStudentContact } = require('../utils/userProfileFields');

const AICTE_LOGIN_URLS = [
  'http://internship.aicte-india.org/api/loginAuth/loginapi.php',
];
const AICTE_API_KEY = 'i0Meh01I1wJHiVsIcgkEuDy0';
const AICTE_TIMEOUT_MS = 20000;

const buildAicteLoginUrlCandidates = () => [...AICTE_LOGIN_URLS];

const buildAicteLoginAttempts = () => {
  const attempts = [];
  for (const url of buildAicteLoginUrlCandidates()) {
    attempts.push({ url, useApiKey: true });
    attempts.push({ url, useApiKey: false });
  }
  return attempts;
};

const postAicteLogin = (email, password, { url, useApiKey }) => new Promise((resolve, reject) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    reject(new Error(`Invalid AICTE login URL: ${url}`));
    return;
  }

  const body = JSON.stringify({ email, password });
  const transport = parsedUrl.protocol === 'http:' ? http : https;
  const headers = {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    Accept: 'application/json',
    'User-Agent': 'well-management-api/1.0',
  };

  if (useApiKey && AICTE_API_KEY) {
    headers['x-api-key'] = AICTE_API_KEY;
  }

  const request = transport.request({
    hostname: parsedUrl.hostname,
    port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
    path: `${parsedUrl.pathname}${parsedUrl.search}`,
    method: 'POST',
    headers,
    timeout: AICTE_TIMEOUT_MS,
  }, (response) => {
    let rawBody = '';

    response.setEncoding('utf8');
    response.on('data', (chunk) => {
      rawBody += chunk;
    });
    response.on('end', () => {
      let data = null;
      try {
        data = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        data = rawBody;
      }

      resolve({
        status: response.statusCode,
        data,
      });
    });
  });

  request.on('timeout', () => {
    request.destroy(new Error('AICTE API timeout'));
  });
  request.on('error', reject);
  request.write(body);
  request.end();
});

class AuthService {
  getRoleMismatchMessage(role) {
    const normalized = String(role || '').toLowerCase();
    if (normalized === 'admin') return "You're not an admin";
    if (normalized === 'mentor') return 'The provided email is not registered as a mentor account.';
    if (normalized === 'student') return "You're not a student";
    if (normalized === 'superadmin') return "You're not a superadmin";
    return 'Invalid account role';
  }

  /**
   * Normalize institute text for robust matching.
   * @param {String} value
   * @returns {String}
   */
  normalizeInstituteText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /**
   * Build deterministic institution ID from institute name.
   * @param {String} instituteName
   * @returns {String|null}
   */
  buildInstitutionIdFromName(instituteName) {
    const normalized = this.normalizeInstituteText(instituteName);
    if (!normalized) return null;
    const hash = crypto
      .createHash('sha1')
      .update(normalized)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
    return `INST-${hash}`;
  }

  /**
   * Match institute name with existing records and return institution ID.
   * @param {String} instituteName
   * @param {String} fallbackInstitutionId
   * @returns {Object}
   */
  async matchInstituteIdByName(instituteName, fallbackInstitutionId = '') {
    const inputName = String(instituteName || '').trim();
    const normalizedInput = this.normalizeInstituteText(inputName);

    // Pull known institution IDs from user records to avoid introducing a new collection.
    const institutionRows = await User.aggregate([
      { $match: { institutionId: { $exists: true, $ne: '' } } },
      {
        $group: {
          _id: '$institutionId',
          count: { $sum: 1 },
          names: { $addToSet: '$institutionName' }
        }
      },
      { $sort: { count: -1 } }
    ]);

    const rankedCandidates = institutionRows
      .map((row) => {
        const institutionId = row._id;
        const normalizedId = this.normalizeInstituteText(institutionId);
        const knownNames = Array.isArray(row.names)
          ? row.names.filter(Boolean).map((name) => this.normalizeInstituteText(name))
          : [];

        let score = 0;
        if (normalizedInput) {
          if (normalizedInput === normalizedId) score = Math.max(score, 100);
          if (normalizedId.includes(normalizedInput) || normalizedInput.includes(normalizedId)) score = Math.max(score, 75);
          if (knownNames.some((name) => name === normalizedInput)) score = Math.max(score, 95);
          if (knownNames.some((name) => name.includes(normalizedInput) || normalizedInput.includes(name))) {
            score = Math.max(score, 70);
          }
        }

        return {
          institutionId,
          score,
          sampleName: row.names?.find(Boolean) || null,
          count: row.count || 0,
        };
      })
      .sort((a, b) => (b.score - a.score) || (b.count - a.count));

    const bestMatch = rankedCandidates[0];
    if (bestMatch && bestMatch.score >= 70) {
      return {
        instituteName: inputName,
        institutionId: bestMatch.institutionId,
        matched: true,
        source: bestMatch.score >= 95 ? 'exact' : 'similar',
        confidence: bestMatch.score,
      };
    }

    const generatedFromName = this.buildInstitutionIdFromName(inputName);
    const resolvedFallback = fallbackInstitutionId || generatedFromName || `AICTE-${Date.now()}`;

    return {
      instituteName: inputName,
      institutionId: resolvedFallback,
      matched: false,
      source: fallbackInstitutionId ? 'fallback' : 'generated',
      confidence: 0,
    };
  }

  /**
   * Generate JWT token for user
   * @param {Object} user - User object
   * @returns {String} JWT token
   */
  generateToken(user) {
    const jwtSecret = String(process.env.JWT_SECRET || '').trim();
    if (!jwtSecret) {
      throw new Error('Server login is misconfigured (JWT_SECRET missing). Please contact support.');
    }

    const payload = {
      userId: user._id,
      email: user.email,
      role: user.role,
      institutionId: user.institutionId
    };

    return jwt.sign(
      payload,
      jwtSecret,
      {
        expiresIn: process.env.JWT_EXPIRE || '7d',
        issuer: 'mohua-wells-api',
        audience: 'mohua-wells-client'
      }
    );
  }

  /**
   * Verify JWT token
   * @param {String} token - JWT token
   * @returns {Object} Decoded token payload
   */
  verifyToken(token) {
    try {
      return jwt.verify(token, process.env.JWT_SECRET, {
        issuer: 'mohua-wells-api',
        audience: 'mohua-wells-client'
      });
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  /**
   * @param {String} portal
   * @returns {'student'|'mentor'|'admin'|null}
   */
  normalizePortal(portal) {
    const value = String(portal || '').trim().toLowerCase();
    return ['student', 'mentor', 'admin'].includes(value) ? value : null;
  }

  async throwLoginFailure({
    normalizedEmail,
    portal = null,
    aicteResult = null,
    mentorResult = null,
  }) {
    const deletedRecord = await AuditLog.findOne({
      action: 'user_deleted',
      'metadata.deletedEmail': normalizedEmail,
    })
      .sort({ createdAt: -1 })
      .lean();

    if (deletedRecord) {
      throw new Error('This account has been deleted. Please contact your administrator.');
    }

    if (portal === 'admin') {
      throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);
    }

    if (portal === 'student') {
      if (aicteResult?.reason === 'service_unavailable') {
        throw new Error('Unable to verify credentials. AICTE service is temporarily unavailable. Please try again later.');
      }
      if (aicteResult?.reason === 'auth_config') {
        throw new Error('Unable to verify credentials. Login verification is misconfigured on the server. Please contact support.');
      }
      if (aicteResult?.reason === 'post_auth_error') {
        throw new Error('AICTE verified your account but login could not be completed. Please contact support.');
      }
      throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);
    }

    if (portal === 'mentor') {
      if (mentorResult?.reason === 'service_unavailable') {
        throw new Error('Unable to verify credentials. PinWell mentor service is temporarily unavailable. Please try again later.');
      }
      throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);
    }

    if (aicteResult?.reason === 'service_unavailable') {
      throw new Error('Unable to verify credentials. AICTE service is temporarily unavailable. Please try again later.');
    }

    if (aicteResult?.reason === 'auth_config') {
      throw new Error('Unable to verify credentials. Login verification is misconfigured on the server. Please contact support.');
    }

    if (aicteResult?.reason === 'post_auth_error') {
      throw new Error('AICTE verified your account but login could not be completed. Please contact support.');
    }

    throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);
  }

  /**
   * Login user with email and password
   * @param {String} email - User email
   * @param {String} password - User password
   * @param {Object} [options]
   * @param {String} [options.portal] - student | mentor | admin
   * @returns {Object} Login response with token and user data
   */
  async login(email, password, options = {}) {
    try {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const portal = this.normalizePortal(options.portal) || 'student';
      console.log(`📝 Starting login process for ${normalizedEmail}${portal ? ` (${portal} portal)` : ''}`);

      // ── Step 1: CHECK LOCAL DATABASE FIRST (OPTIMIZED FLOW) ──────────────
      console.log(`🔍 Checking local database for ${normalizedEmail}`);
      const existingUser = await User.findOne({ email: normalizedEmail }).select('+password');
      
      if (existingUser) {
        console.log(`✅ User found in database. Role: ${existingUser.role}`);
        
        // Check if account is active
        if (!existingUser.isActive) {
          throw new Error('Your account is deactivated. Please contact your administrator.');
        }

        // Verify password
        const isPasswordValid = await existingUser.matchPassword(password);
        if (!isPasswordValid) {
          if (portal === 'mentor' && ['admin', 'superadmin'].includes(existingUser.role)) {
            throw new Error('This email is registered as an administrator. Please use the Admin login page.');
          }

          if (existingUser.role === 'student') {
            console.log(`⚠️ Local password mismatch for student ${normalizedEmail}; trying AICTE fallback`);
            const aicteResult = await this.loginViaAICTE(normalizedEmail, password);

            if (aicteResult.isStudent && aicteResult.response.success) {
              console.log(`✅ AICTE fallback login successful for existing student ${normalizedEmail}`);
              return aicteResult.response;
            }

            if (aicteResult.reason === 'service_unavailable') {
              throw new Error('Unable to verify credentials. AICTE service is temporarily unavailable. Please try again later.');
            }

            if (aicteResult.reason === 'auth_config') {
              throw new Error('Unable to verify credentials. Login verification is misconfigured on the server. Please contact support.');
            }

            if (aicteResult.reason === 'post_auth_error') {
              throw new Error('AICTE verified your account but login could not be completed. Please contact support.');
            }
          }

          if (existingUser.role === 'mentor') {
            if (portal === 'mentor') {
              console.log(`PinWell mentor fallback for existing mentor ${normalizedEmail} (portal=${portal})`);
              const mentorResult = await this.loginViaPinwellMentor(normalizedEmail, password);

              if (mentorResult.isMentor && mentorResult.response.success) {
                console.log(`PinWell fallback login successful for existing mentor ${normalizedEmail}`);
                return mentorResult.response;
              }

              if (mentorResult.reason === 'service_unavailable') {
                throw new Error('Unable to verify credentials. PinWell mentor service is temporarily unavailable. Please try again later.');
              }

              if (mentorResult.reason === 'role_mismatch') {
                throw new Error('This email is registered as an administrator. Please use the Admin login page.');
              }
            }

            if (portal === 'student') {
              throw new Error('This email is registered as a mentor. Please use the Mentor login page.');
            }

            throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);
          }

          throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);
        }

        // Update last login
        existingUser.lastLogin = new Date();
        await existingUser.save();

        // Generate JWT token
        const token = this.generateToken(existingUser);
        const userData = existingUser.getPublicProfile();

        console.log(`✅ Login successful for ${normalizedEmail} (${existingUser.role})`);
        
        return {
          success: true,
          message: MESSAGES.SUCCESS.LOGIN,
          data: {
            token,
            user: userData
          }
        };
      }

      // ── Step 2: User NOT in DB → portal-specific external auth ───────────
      console.log(`❌ User not found in local database`);

      if (portal === 'admin') {
        await this.throwLoginFailure({ normalizedEmail, portal });
      }

      let aicteResult = null;
      let mentorResult = null;

      if (portal !== 'mentor') {
        console.log(`🌐 Attempting AICTE authentication for: ${normalizedEmail}`);
        aicteResult = await this.loginViaAICTE(normalizedEmail, password);

        if (aicteResult.isStudent && aicteResult.response.success) {
          console.log(`✅ AICTE authentication successful for: ${normalizedEmail}`);
          return aicteResult.response;
        }
      }

      if (portal === 'mentor') {
        console.log(`🌐 Attempting PinWell mentor verification for: ${normalizedEmail}`);
        mentorResult = await this.loginViaPinwellMentor(normalizedEmail, password);

        if (mentorResult.isMentor && mentorResult.response.success) {
          console.log(`✅ PinWell mentor verification successful for: ${normalizedEmail}`);
          return mentorResult.response;
        }
      }

      if (aicteResult?.reason) {
        console.warn(`⚠️ AICTE login failed for ${normalizedEmail}. reason=${aicteResult.reason}; status=${String(aicteResult.upstreamStatus || '')}; message=${String(aicteResult.upstreamMessage || '')}`);
      }

      await this.throwLoginFailure({
        normalizedEmail,
        portal,
        aicteResult,
        mentorResult,
      });

    } catch (error) {
      throw error;
    }
  }

  /**
   * Create or update a student in MongoDB after AICTE verification succeeds.
   */
  async persistAicteStudentUser({
    email,
    password,
    studentData,
    studentUid,
    instituteName,
    instituteId,
    instituteLocation,
    studentContact,
  }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();

    const fallbackInstitutionId = instituteId
      ? `AICTE-${instituteId}`
      : studentUid
      ? `AICTE-${studentUid}`
      : `AICTE-${Date.now()}`;

    const instituteMatch = await this.matchInstituteIdByName(instituteName, fallbackInstitutionId);
    let resolvedInstitutionId = normalizeInstitutionId(instituteMatch.institutionId) || instituteMatch.institutionId;
    if (!resolvedInstitutionId) {
      resolvedInstitutionId = normalizeInstitutionId(fallbackInstitutionId) || String(instituteId || studentUid || Date.now());
    }

    const fullName = [
      studentData.student_first_name,
      studentData.student_middle_name,
      studentData.student_last_name,
    ].filter(Boolean).join(' ') || normalizedEmail.split('@')[0];

    const aicteProfile = {
      student_uid:            studentUid,
      student_first_name:     studentData.student_first_name || '',
      student_middle_name:    studentData.student_middle_name || '',
      student_last_name:      studentData.student_last_name  || '',
      student_email:          studentData.student_email      || normalizedEmail,
      student_contact:        studentContact,
      student_course:         studentData.student_course     || '',
      student_stream:         studentData.student_stream     || '',
      student_year:           studentData.student_year       || '',
      student_city:           studentData.student_city       || '',
      student_state:          studentData.student_state      || '',
      institute_id:           instituteId,
      institute_location:     instituteLocation,
      student_highest_degree: studentData.student_highest_degree || '',
    };

    const lookup = [{ email: normalizedEmail }];
    if (studentUid) {
      lookup.push({ internshipId: studentUid });
      lookup.push({ pinwellUid: studentUid });
      lookup.push({ 'aicteProfile.student_uid': studentUid });
    }

    let user = await User.findOne({ $or: lookup }).select('+password');

    const applyStudentFields = (targetUser) => {
      targetUser.name = fullName;
      targetUser.email = normalizedEmail;
      if (!['admin', 'superadmin'].includes(String(targetUser.role || '').toLowerCase())) {
        targetUser.role = 'student';
      }
      targetUser.institutionId = resolvedInstitutionId;
      if (instituteName) {
        targetUser.institutionName = instituteName;
      }
      targetUser.aicteVerified = true;
      targetUser.verificationDate = new Date();
      targetUser.lastLogin = new Date();
      targetUser.aicteProfile = aicteProfile;
      targetUser.isActive = true;
      targetUser.password = password;
      if (studentUid) {
        targetUser.internshipId = studentUid;
        targetUser.pinwellUid = studentUid;
      }
      if (studentContact) {
        targetUser.profile = targetUser.profile || {};
        targetUser.profile.phone = studentContact;
      }
      if (studentData.student_city) {
        targetUser.city = studentData.student_city;
      }
      if (studentData.student_state) {
        targetUser.state = studentData.student_state;
      }
    };

    if (!user) {
      user = new User({
        name: fullName,
        email: normalizedEmail,
        role: 'student',
        institutionId: resolvedInstitutionId,
        institutionName: instituteName || '',
        internshipId: studentUid || `INT-${Date.now()}`,
        pinwellUid: studentUid || undefined,
        aicteVerified: true,
        verificationDate: new Date(),
        lastLogin: new Date(),
        password,
        isActive: true,
        aicteProfile,
        city: studentData.student_city || '',
        state: studentData.student_state || '',
        profile: studentContact ? { phone: studentContact } : undefined,
      });
    } else {
      applyStudentFields(user);
    }

    try {
      await user.save();
    } catch (error) {
      if (error?.code === 11000 && studentUid) {
        const existingByUid = await User.findOne({ internshipId: studentUid }).select('+password');
        if (existingByUid) {
          applyStudentFields(existingByUid);
          await existingByUid.save();
          return { user: existingByUid, instituteMatch, aicteProfile };
        }
      }
      throw error;
    }

    console.log(`✅ AICTE student persisted in MongoDB: ${normalizedEmail} (${user._id})`);
    return { user, instituteMatch, aicteProfile };
  }

  /**
   * Login via AICTE API for students
   * @param {String} email
   * @param {String} password
   * @returns {Object}
   */
  async loginViaAICTE(email, password) {
    try {
      const normalizeAicteStatus = (rawStatus) =>
        rawStatus === true || rawStatus === 'true' || rawStatus === 1 || rawStatus === '1';

      const passwordText = String(password || '');
      const trimmedPassword = passwordText.trim();
      const encodedPassword = Buffer.from(trimmedPassword, 'utf8').toString('base64');
      const passwordVariants = [
        passwordText,
        ...(trimmedPassword && trimmedPassword !== passwordText ? [trimmedPassword] : []),
        ...(encodedPassword && encodedPassword !== passwordText ? [encodedPassword] : []),
      ];

      let lastRejectedResult = null;
      const aicteAttempts = buildAicteLoginAttempts();

      // Keep an extra timeout guard over axios timeout.
      for (const passwordVariant of passwordVariants) {
        let credentialRejected = false;

        for (const attempt of aicteAttempts) {
          let response;
          try {
            response = await postAicteLogin(email, passwordVariant, attempt);
          } catch (error) {
            console.warn(
              `AICTE login transport error for ${email} via ${attempt.url} (apiKey=${attempt.useApiKey}): ${error.message}`
            );
            continue;
          }

          if (response.status === 403 && attempt.useApiKey) {
            continue;
          }

          if (response.status === 404 || response.status === 405) {
            console.warn(
              `AICTE login HTTP ${response.status} for ${email} via ${attempt.url} (apiKey=${attempt.useApiKey})`
            );
            continue;
          }

          if (response.status >= 500) {
            return {
              isStudent: false,
              reason: 'service_unavailable',
              upstreamStatus: response.status,
              upstreamMessage: response?.data?.message || `AICTE HTTP ${response.status}`,
            };
          }

          const rawStatus = response?.data?.status;
          const isAicteSuccess = normalizeAicteStatus(rawStatus);

          if (!response.data || !isAicteSuccess) {
            if (response.status === 200) {
              credentialRejected = true;
              lastRejectedResult = {
                isStudent: false,
                reason: 'rejected',
                upstreamStatus: rawStatus,
                upstreamMessage: response?.data?.message || 'AICTE rejected credentials',
              };
              break;
            }

            lastRejectedResult = {
              isStudent: false,
              reason: 'service_unavailable',
              upstreamStatus: response.status,
              upstreamMessage: response?.data?.message || `AICTE HTTP ${response.status}`,
            };
            continue;
          }

          credentialRejected = false;

          console.log(`✅ AICTE credentials accepted for ${email} via ${attempt.url} (apiKey=${attempt.useApiKey})`);

          const studentData = response.data.student || response.data.data || {};
          const studentUid = studentData.student_uid || studentData.uid || '';

          const instituteName =
            studentData.institute_name ||
            studentData.institution_name ||
            studentData.student_institute_name ||
            studentData.student_institute ||
            studentData.college_name ||
            studentData.student_college_name ||
            studentData.student_college ||
            '';

          const instituteId = studentData.institute_id || '';
          const instituteLocation = studentData.institute_location || '';
          const studentContact = extractAicteStudentContact(studentData);

          const { user, instituteMatch, aicteProfile } = await this.persistAicteStudentUser({
            email,
            password,
            studentData,
            studentUid,
            instituteName,
            instituteId,
            instituteLocation,
            studentContact,
          });

          const token = this.generateToken(user);
          const userData = user.getPublicProfile();

          return {
            isStudent: true,
            response: {
              success: true,
              message: 'AICTE login successful',
              data: {
                token,
                user: userData,
                instituteMatching: instituteMatch,
                internshipData: {
                  student_uid:            aicteProfile.student_uid,
                  student_first_name:     aicteProfile.student_first_name,
                  student_middle_name:    aicteProfile.student_middle_name,
                  student_last_name:      aicteProfile.student_last_name,
                  student_email:          aicteProfile.student_email,
                  student_contact:        aicteProfile.student_contact,
                  student_course:         aicteProfile.student_course,
                  student_stream:         aicteProfile.student_stream,
                  student_year:           aicteProfile.student_year,
                  student_city:           aicteProfile.student_city,
                  student_state:          aicteProfile.student_state,
                  institute_id:           aicteProfile.institute_id,
                  institute_location:     aicteProfile.institute_location,
                  student_highest_degree: aicteProfile.student_highest_degree
                }
              }
            }
          };
        }

        if (credentialRejected) {
          continue;
        }
      }

      // AICTE authentication explicitly rejected credentials.
      return lastRejectedResult || {
        isStudent: false,
        reason: 'service_unavailable',
        upstreamStatus: '',
        upstreamMessage: 'AICTE login API unreachable from application server',
      };

    } catch (error) {
      const upstreamStatus = error?.response?.status;
      const upstreamMessage = error?.response?.data?.message || error.message;
      const errorText = String(upstreamMessage || error.message || '');
      const isTimeout = /timeout/i.test(errorText);
      const isNetwork = !error?.response && Boolean(error?.request);
      const isJwtConfig = /JWT_SECRET|secretOrPrivateKey/i.test(errorText);
      const isMongoError = error?.name === 'ValidationError'
        || error?.name === 'MongoServerError'
        || error?.code === 11000;

      console.warn(
        `AICTE login path error for ${email}: status=${upstreamStatus || 'none'}; network=${isNetwork}; timeout=${isTimeout}; jwt=${isJwtConfig}; mongo=${isMongoError}; message=${errorText}`
      );

      if (upstreamStatus === 403 || isJwtConfig) {
        return {
          isStudent: false,
          reason: 'auth_config',
          upstreamStatus,
          upstreamMessage: isJwtConfig
            ? 'JWT_SECRET is not configured on the server'
            : (upstreamMessage || 'AICTE API rejected the server API key'),
        };
      }

      if (isMongoError) {
        console.error(`AICTE MongoDB persist failed for ${email}:`, errorText);
        return {
          isStudent: false,
          reason: 'post_auth_error',
          upstreamStatus,
          upstreamMessage: errorText,
        };
      }

      return {
        isStudent: false,
        reason: 'service_unavailable',
        upstreamStatus,
        upstreamMessage: errorText,
      };
    }
  }

  /**
   * Login via PinWell mentor API.
   *
   * The supplied mentor API is a protected mentor registry endpoint. We use it
   * to verify that an email belongs to an active PinWell mentor, then create or
   * update the local mentor account so the existing JWT/session flow continues
   * to work for web and mobile clients.
   *
   * @param {String} email
   * @param {String} password
   * @returns {Object}
   */
  async loginViaPinwellMentor(email, password) {
    try {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const mentorData = await findPinwellMentorByEmail(normalizedEmail);

      if (!mentorData) {
        return {
          isMentor: false,
          reason: 'rejected',
          upstreamMessage: 'Mentor email not found in PinWell mentor API',
        };
      }

      const instituteName = mentorData.institute_name || '';
      const instituteId = mentorData.institute_id || '';
      const fallbackInstitutionId = instituteId
        ? `AICTE-${instituteId}`
        : mentorData.uid
        ? `AICTE-${mentorData.uid}`
        : `AICTE-MENTOR-${Date.now()}`;

      const instituteMatch = await this.matchInstituteIdByName(instituteName, fallbackInstitutionId);
      const resolvedInstitutionId = normalizeInstitutionId(instituteMatch.institutionId) || instituteMatch.institutionId;
      const fullName = mentorData.name || normalizedEmail.split('@')[0];

      let user = await User.findOne({ email: normalizedEmail }).select('+password');

      if (user && user.role !== 'mentor') {
        return {
          isMentor: false,
          reason: 'role_mismatch',
          upstreamMessage: `Email exists locally as ${user.role}`,
        };
      }

      if (!user) {
        user = new User({
          name: fullName,
          email: normalizedEmail,
          role: 'mentor',
          institutionId: resolvedInstitutionId,
          institutionName: instituteName || undefined,
          pid: mentorData.uid || instituteId || undefined,
          pinwellUid: mentorData.uid || undefined,
          city: mentorData.city || '',
          state: mentorData.state || '',
          isActive: true,
          password,
          mustChangePassword: false,
          profile: {
            phone: mentorData.phone || undefined,
          },
          lastLogin: new Date(),
        });
      } else {
        if (!user.isActive) {
          throw new Error('Your account is deactivated. Please contact your administrator.');
        }

        user.name = fullName;
        user.email = normalizedEmail;
        user.institutionId = resolvedInstitutionId;
        if (instituteName) user.institutionName = instituteName;
        if (mentorData.uid || instituteId) user.pid = mentorData.uid || instituteId;
        if (mentorData.uid) user.pinwellUid = mentorData.uid;
        if (mentorData.city) user.city = mentorData.city;
        if (mentorData.state) user.state = mentorData.state;
        if (mentorData.phone) {
          user.profile = user.profile || {};
          user.profile.phone = mentorData.phone;
        }
        user.password = password;
        user.lastLogin = new Date();
      }

      await user.save();

      const token = this.generateToken(user);
      const userData = user.getPublicProfile();

      return {
        isMentor: true,
        response: {
          success: true,
          message: 'PinWell mentor login successful',
          data: {
            token,
            user: userData,
            instituteMatching: instituteMatch,
            mentorData: {
              uid: mentorData.uid,
              name: mentorData.name,
              email: mentorData.email,
              phone: mentorData.phone,
              institute_id: mentorData.institute_id,
              institute_name: mentorData.institute_name,
              institute_location: mentorData.institute_location,
              city: mentorData.city,
              state: mentorData.state,
            },
          },
        },
      };
    } catch (error) {
      const errorText = String(error?.message || '');
      const isValidation = error?.name === 'ValidationError';

      console.warn(`PinWell mentor API error for ${email}: ${errorText}`);

      return {
        isMentor: false,
        reason: isValidation ? 'rejected' : 'service_unavailable',
        upstreamMessage: errorText,
      };
    }
  }

  /**
   * Register new user
   * @param {Object} userData - User registration data
   * @returns {Object} Registration response
   */
  async register(userData) {
    try {
      // Check if user already exists
      const existingUser = await User.findOne({ email: userData.email });
      if (existingUser) {
        throw new Error('User with this email already exists');
      }

      // Create new user
      const user = new User(userData);
      await user.save();

      // Generate token
      const token = this.generateToken(user);

      // Get public profile
      const userProfile = user.getPublicProfile();

      return {
        success: true,
        message: 'User registered successfully',
        data: {
          token,
          user: userProfile
        }
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Fetch internship data from external API
   * @param {Object} user - User object
   * @returns {Object} Internship data
   */
  async fetchInternshipData(user) {
    try {
      if (!process.env.INTERNSHIP_API_URL || !process.env.INTERNSHIP_API_KEY) {
        console.warn('Internship API configuration missing');
        return null;
      }

      const response = await axios.get(
        `${process.env.INTERNSHIP_API_URL}/users/${user.email}`,
        {
          headers: {
            'Authorization': `Bearer ${process.env.INTERNSHIP_API_KEY}`,
            'Content-Type': 'application/json'
          },
          timeout: 5000 // 5 second timeout
        }
      );

      return {
        internshipId: response.data.internshipId,
        program: response.data.program,
        institution: response.data.institution,
        mentor: response.data.mentor,
        startDate: response.data.startDate,
        endDate: response.data.endDate,
        status: response.data.status
      };

    } catch (error) {
      console.error('Internship API error:', error.message);
      
      // Return mock data for development
      if (process.env.NODE_ENV === 'development') {
        return {
          internshipId: `INT-${Date.now()}`,
          program: 'MoHUA Well Documentation',
          institution: user.institutionId,
          mentor: 'System Assigned',
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), // 90 days
          status: 'active'
        };
      }

      throw error;
    }
  }

  /**
   * Refresh JWT token
   * @param {String} token - Current JWT token
   * @returns {Object} New token
   */
  async refreshToken(token) {
    try {
      const decoded = this.verifyToken(token);
      const user = await User.findById(decoded.userId);
      
      if (!user || !user.isActive) {
        throw new Error('User not found or inactive');
      }

      const newToken = this.generateToken(user);
      
      return {
        success: true,
        message: 'Token refreshed successfully',
        data: {
          token: newToken,
          user: user.getPublicProfile()
        }
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Logout user (client-side token removal)
   * @returns {Object} Logout response
   */
  logout() {
    return {
      success: true,
      message: MESSAGES.SUCCESS.LOGOUT
    };
  }

  /**
   * Get user by token
   * @param {String} token - JWT token
   * @returns {Object} User data
   */
  async getUserByToken(token) {
    try {
      const decoded = this.verifyToken(token);
      const user = await User.findById(decoded.userId);
      
      if (!user || !user.isActive) {
        throw new Error('User not found or inactive');
      }

      return user.getPublicProfile();
    } catch (error) {
      throw error;
    }
  }

  /**
   * Validate user permissions for specific actions
   * @param {Object} user - User object
   * @param {String} action - Action to validate
   * @param {Object} resource - Resource being accessed (optional)
   * @returns {Boolean} Permission granted
   */
  validatePermissions(user, action, resource = null) {
    const { USER_ROLES } = require('../utils/constants');

    switch (action) {
      case 'submit_well':
        return user.role === USER_ROLES.STUDENT;
      
      case 'approve_well':
      case 'reject_well':
        return [USER_ROLES.MENTOR, USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role);
      
      case 'view_analytics':
        return [USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role);
      
      case 'manage_users':
        return user.role === USER_ROLES.SUPERADMIN;
      
      case 'view_own_wells':
        if (user.role === USER_ROLES.STUDENT) {
          return !resource || resource.studentId.toString() === user._id.toString();
        }
        if (user.role === USER_ROLES.MENTOR) {
          return !resource || resource.mentorId.toString() === user._id.toString();
        }
        return false;
      
      case 'export_data':
        return [USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role);
      
      default:
        return false;
    }
  }

  /**
   * Generate password reset token
   * @param {String} email - User email
   * @returns {Object} Reset token response
   */
  async generatePasswordResetToken(email, role = null) {
    try {
      if (role === 'admin' || role === 'superadmin') {
        throw new Error('Admin password reset is disabled. Contact superadmin support.');
      }

      const user = await User.findOne({ email, isActive: true });
      if (!user) {
        if (role) {
          const mismatchError = new Error(this.getRoleMismatchMessage(role));
          mismatchError.code = 'ROLE_MISMATCH';
          throw mismatchError;
        }
        throw new Error('User not found');
      }

      // Role-scoped forgot-password: do not generate reset tokens on role mismatch.
      if (role && user.role !== role) {
        const mismatchError = new Error(this.getRoleMismatchMessage(role));
        mismatchError.code = 'ROLE_MISMATCH';
        throw mismatchError;
      }

      // Generate one-time reset token (expires in 1 hour)
      const resetToken = crypto.randomBytes(32).toString('hex');
      const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
      user.passwordResetTokenHash = resetTokenHash;
      user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await user.save({ validateBeforeSave: false });

      return {
        success: true,
        message: 'Password reset token generated',
        data: {
          resetToken,
          expiresIn: '1 hour',
          user: {
            email: user.email,
            name: user.name,
            role: user.role
          }
        }
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Reset password using reset token
   * @param {String} resetToken - Password reset token
   * @param {String} newPassword - New password
   * @returns {Object} Reset response
   */
  async resetPassword(resetToken, newPassword, role = null) {
    try {
      if (role === 'admin' || role === 'superadmin') {
        throw new Error('Admin password reset is disabled. Contact superadmin support.');
      }

      const tokenHash = crypto.createHash('sha256').update(String(resetToken || '')).digest('hex');

      const query = {
        isActive: true,
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() }
      };
      if (role) query.role = role;

      const user = await User.findOne(query).select('+passwordResetTokenHash +passwordResetExpiresAt');

      if (!user) {
        throw new Error('Invalid or expired reset token');
      }

      // Update password
      user.password = newPassword;
      user.passwordResetTokenHash = null;
      user.passwordResetExpiresAt = null;
      await user.save();

      return {
        success: true,
        message: 'Password reset successfully'
      };

    } catch (error) {
      throw error;
    }
  }
}

module.exports = new AuthService();
module.exports.verifyAicteLoginConfig = async () => {
  try {
    const attempts = buildAicteLoginAttempts();
    let lastResult = null;

    for (const attempt of attempts) {
      try {
        const response = await postAicteLogin(
          'healthcheck@example.com',
          'invalid-password',
          attempt
        );

        lastResult = {
          status: response.status,
          url: attempt.url,
          useApiKey: attempt.useApiKey,
          message: response?.data?.message || '',
        };

        if (response.status === 403 && attempt.useApiKey) {
          continue;
        }

        if (response.status === 404 || response.status === 405) {
          continue;
        }

        if (response.status >= 500) {
          continue;
        }

        if (response.status === 200 && response?.data && typeof response.data.status !== 'undefined') {
          return {
            ok: true,
            message: 'AICTE login API reachable',
            status: response.status,
            url: attempt.url,
            usedApiKey: attempt.useApiKey,
          };
        }
      } catch (error) {
        lastResult = {
          status: null,
          url: attempt.url,
          useApiKey: attempt.useApiKey,
          message: error.message,
        };
      }
    }

    if (lastResult?.status === 403) {
      return {
        ok: false,
        message: lastResult.message || 'Invalid AICTE API key',
        status: lastResult.status,
        url: lastResult.url || AICTE_LOGIN_URLS[AICTE_LOGIN_URLS.length - 1],
      };
    }

    return {
      ok: false,
      message: lastResult?.message || `AICTE login API unreachable (last HTTP ${lastResult?.status || 'none'})`,
      status: lastResult?.status || null,
      url: lastResult?.url || AICTE_LOGIN_URLS[AICTE_LOGIN_URLS.length - 1],
    };
  } catch (error) {
    return {
      ok: false,
      message: error?.response?.data?.message || error.message,
      status: error?.response?.status || null,
      url: AICTE_LOGIN_URLS[AICTE_LOGIN_URLS.length - 1],
    };
  }
};
