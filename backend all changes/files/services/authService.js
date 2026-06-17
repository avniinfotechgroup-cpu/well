const jwt = require('jsonwebtoken');
const axios = require('axios');
const crypto = require('crypto');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { MESSAGES } = require('../utils/constants');

const AICTE_LOGIN_URL = process.env.AICTE_API_URL || 'https://internship.aicte-india.org/api/loginAuth/loginapi.php';
const AICTE_API_KEY = process.env.AICTE_API_KEY || 'i0Meh01I1wJHiVsIcgkEuDy0';
const AICTE_TIMEOUT_MS = Number(process.env.AICTE_TIMEOUT_MS || 10000);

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
    const payload = {
      userId: user._id,
      email: user.email,
      role: user.role,
      institutionId: user.institutionId
    };

    return jwt.sign(
      payload,
      process.env.JWT_SECRET,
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
   * Login user with email and password
   * @param {String} email - User email
   * @param {String} password - User password
   * @returns {Object} Login response with token and user data
   */
  async login(email, password) {
    try {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      console.log(`📝 Starting login process for ${normalizedEmail}`);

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
          if (existingUser.role === 'student') {
            console.log(`⚠️ Local password mismatch for student ${normalizedEmail}; trying AICTE fallback`);
            const aicteResult = await this.loginViaAICTE(normalizedEmail, password);

            if (aicteResult.isStudent && aicteResult.response.success) {
              console.log(`✅ AICTE fallback login successful for existing student ${normalizedEmail}`);
              return aicteResult.response;
            }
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

      // ── Step 2: User NOT in DB → Try AICTE API (for new students) ────────
      console.log(`❌ User not found in local database`);
      console.log(`🌐 Attempting AICTE authentication for new student: ${normalizedEmail}`);
      
      const aicteResult = await this.loginViaAICTE(normalizedEmail, password);
      
      if (aicteResult.isStudent && aicteResult.response.success) {
        console.log(`✅ AICTE authentication successful for new student: ${normalizedEmail}`);
        return aicteResult.response;
      }

      // ── Step 3: AICTE also failed → Invalid credentials ──────────────────
      if (aicteResult.reason) {
        console.warn(`⚠️ AICTE login failed for ${normalizedEmail}. reason=${aicteResult.reason}; status=${String(aicteResult.upstreamStatus || '')}; message=${String(aicteResult.upstreamMessage || '')}`);
      }

      // Check if user was deleted
      const deletedRecord = await AuditLog.findOne({
        action: 'user_deleted',
        'metadata.deletedEmail': normalizedEmail
      })
        .sort({ createdAt: -1 })
        .lean();

      if (deletedRecord) {
        throw new Error('This account has been deleted. Please contact your administrator.');
      }

      // Final error message
      if (aicteResult.reason === 'service_unavailable') {
        throw new Error('Unable to verify credentials. AICTE service is temporarily unavailable. Please try again later.');
      }

      throw new Error(MESSAGES.ERROR.INVALID_CREDENTIALS);

    } catch (error) {
      throw error;
    }
  }

  /**
   * Login via AICTE API for students
   * @param {String} email
   * @param {String} password
   * @returns {Object}
   */
  async loginViaAICTE(email, password) {
    try {
      // Keep an extra timeout guard over axios timeout.
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('AICTE API timeout')), AICTE_TIMEOUT_MS + 1000)
      );

      // Call AICTE API
      const apiCall = axios.post(
        AICTE_LOGIN_URL,
        { email, password },
        {
          headers: {
            'x-api-key': AICTE_API_KEY,
            'Content-Type': 'application/json'
          },
          timeout: AICTE_TIMEOUT_MS
        }
      );

      const response = await Promise.race([apiCall, timeoutPromise]);
      const rawStatus = response?.data?.status;
      const isAicteSuccess = rawStatus === true || rawStatus === 'true' || rawStatus === 1 || rawStatus === '1';

      // Check if AICTE authentication successful
      if (response.data && isAicteSuccess) {
        // Extract student object from API response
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

        // Extract institute_id if available (new field from AICTE)
        const instituteId = studentData.institute_id || '';
        const instituteLocation = studentData.institute_location || '';

        // Build fallback institutionId - prefer institute_id over student_uid
        // This ensures we use the correct institution identifier when available
        const fallbackInstitutionId = instituteId
          ? `AICTE-${instituteId}`           // ✅ Best: Use institute_id (e.g., AICTE-1-7509401)
          : studentUid
          ? `AICTE-${studentUid}`            // ⚠️  Fallback: Use student_uid only if institute_id not available
          : `AICTE-${Date.now()}`;           // ❌ Last resort: Generate timestamp-based ID

        const instituteMatch = await this.matchInstituteIdByName(instituteName, fallbackInstitutionId);
        const resolvedInstitutionId = instituteMatch.institutionId;

        const fullName = [
          studentData.student_first_name,
          studentData.student_middle_name,
          studentData.student_last_name
        ].filter(Boolean).join(' ') || email.split('@')[0];

        // Build the aicteProfile to persist
        const aicteProfile = {
          student_uid:            studentUid,
          student_first_name:     studentData.student_first_name || '',
          student_middle_name:    studentData.student_middle_name || '',
          student_last_name:      studentData.student_last_name  || '',
          student_email:          studentData.student_email      || email,
          student_contact:        studentData.student_contact    || '',
          student_course:         studentData.student_course     || '',
          student_stream:         studentData.student_stream     || '',
          student_year:           studentData.student_year       || '',
          student_city:           studentData.student_city       || '',
          student_state:          studentData.student_state      || '',
          institute_id:           instituteId,
          institute_location:     instituteLocation,
          student_highest_degree: studentData.student_highest_degree || ''
        };

        // Find or create student in local DB
        let user = await User.findOne({ email });

        if (!user) {
          // Create new student from AICTE data
          user = new User({
            name: fullName,
            email: email,
            role: 'student',
            institutionId: resolvedInstitutionId,
            institutionName: instituteName || undefined,
            internshipId: studentUid || `INT-${Date.now()}`,
            aicteVerified: true,
            verificationDate: new Date(),
            lastLogin: new Date(),
            password: Math.random().toString(36).slice(-16), // random, never used
            isActive: true,
            aicteProfile,
            profile: {
              phone: studentData.student_contact || undefined
            }
          });
          await user.save();
        } else {
          // Update existing user with latest AICTE data
          user.name = fullName;
          user.aicteVerified = true;
          user.verificationDate = new Date();
          user.lastLogin = new Date();
          user.aicteProfile = aicteProfile;
          
          // ALWAYS update institutionId with latest resolved value
          // This ensures old incorrect IDs (like AICTE-STU...) get fixed on re-login
          user.institutionId = resolvedInstitutionId;
          
          if (instituteName) {
            user.institutionName = instituteName;
          }
          if (!user.internshipId && studentUid) {
            user.internshipId = studentUid;
          }
          if (studentData.student_contact) {
            user.profile = user.profile || {};
            user.profile.phone = studentData.student_contact;
          }
          user.password = password;
          await user.save();
        }

        // Generate JWT token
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

      // AICTE authentication explicitly rejected credentials.
      return {
        isStudent: false,
        reason: 'rejected',
        upstreamStatus: rawStatus,
        upstreamMessage: response?.data?.message || 'AICTE rejected credentials'
      };

    } catch (error) {
      const upstreamStatus = error?.response?.status;
      const upstreamMessage = error?.response?.data?.message || error.message;

      console.warn(`AICTE API error for ${email}: ${upstreamMessage}`);

      return {
        isStudent: false,
        reason: 'service_unavailable',
        upstreamStatus,
        upstreamMessage,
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
