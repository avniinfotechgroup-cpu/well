const authService = require('../services/authService');
const emailService = require('../services/emailService');
const { successResponse, errorResponse } = require('../utils/response');
const { MESSAGES } = require('../utils/constants');

const inferPortalFromRole = (role) => {
  const normalized = String(role || '').toLowerCase();
  if (['admin', 'superadmin'].includes(normalized)) return 'admin';
  if (normalized === 'mentor') return 'mentor';
  return 'student';
};

const resolveLoginPortal = (req, requestedPortal) => {
  const fromBody = String(requestedPortal || '').trim().toLowerCase();
  if (['student', 'mentor', 'admin'].includes(fromBody)) return fromBody;

  const fromHeader = String(req.headers['x-login-portal'] || '').trim().toLowerCase();
  if (['student', 'mentor', 'admin'].includes(fromHeader)) return fromHeader;

  const referer = String(req.headers.referer || req.headers.origin || '').toLowerCase();
  if (referer.includes('mentor-login')) return 'mentor';
  if (referer.includes('admin-login')) return 'admin';

  return 'student';
};

const portalRoleAllowed = (portal, role) => {
  const normalizedRole = String(role || '').toLowerCase();
  return (
    (portal === 'student' && normalizedRole === 'student') ||
    (portal === 'mentor' && normalizedRole === 'mentor') ||
    (portal === 'admin' && ['admin', 'superadmin'].includes(normalizedRole))
  );
};

const buildPortalAccessDeniedMessage = (portal, role) => {
  const normalizedRole = String(role || '').toLowerCase();
  if (portal === 'student' && ['admin', 'superadmin'].includes(normalizedRole)) {
    return 'Please use the Admin Portal to sign in.';
  }
  if (portal === 'student' && normalizedRole === 'mentor') {
    return 'Please use the Mentor Portal to sign in.';
  }
  if (portal === 'admin' && normalizedRole === 'student') {
    return 'Students must use the Student Portal to sign in.';
  }
  if (portal === 'admin' && normalizedRole === 'mentor') {
    return 'Mentors must use the Mentor Portal to sign in.';
  }
  if (portal === 'mentor' && normalizedRole === 'student') {
    return 'Students must use the Student Portal to sign in.';
  }
  if (portal === 'mentor' && ['admin', 'superadmin'].includes(normalizedRole)) {
    return 'Please use the Admin Portal to sign in.';
  }
  return `Access denied for ${portal} portal`;
};

class AuthController {
  /**
   * User login
   * POST /api/auth/login
   */
  async login(req, res) {
    try {
      const startTime = Date.now();
      const { email, password, portal: requestedPortal } = req.validatedData;
      const servicePortal = resolveLoginPortal(req, requestedPortal);
      console.log('🔐 Login request received:', email, `(portal: ${servicePortal})`);
      
      console.log(`⏱️  Validation took ${Date.now() - startTime}ms`);

      const serviceStart = Date.now();
      const result = await authService.login(email, password, { portal: servicePortal });
      console.log(`⏱️  Auth service took ${Date.now() - serviceStart}ms`);

      const role = result?.data?.user?.role;
      const portalForCheck = servicePortal || inferPortalFromRole(role);

      if (portalForCheck && role && !portalRoleAllowed(portalForCheck, role)) {
        return errorResponse(
          res,
          buildPortalAccessDeniedMessage(portalForCheck, role),
          403
        );
      }

      // Set HTTP-only cookie for web clients
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      };

      res.cookie('token', result.data.token, cookieOptions);

      console.log(`✅ Login successful for ${email} (total: ${Date.now() - startTime}ms)`);
      return successResponse(
        res,
        {
          user: result.data.user,
          internshipData: result.data.internshipData,
          token: result.data.token // Always include token for all clients
        },
        result.message
      );

    } catch (error) {
      console.error('❌ Login error:', error.message);

      const dbUnavailable = /buffering timed out|MongoNetworkError|MongoServerSelectionError|Database is temporarily unavailable/i.test(
        String(error.message || '')
      );

      if (dbUnavailable) {
        return errorResponse(
          res,
          'Database is temporarily unavailable. Please try again in a moment or contact support.',
          503
        );
      }

      return errorResponse(res, error.message, 401);
    }
  }

  /**
   * GET /api/auth/login-diagnostics
   * Public ops endpoint — checks AICTE + JWT config on this server (no secrets returned).
   */
  async getLoginDiagnostics(req, res) {
    try {
      const jwtConfigured = Boolean(String(process.env.JWT_SECRET || '').trim());
      const mongoose = require('mongoose');
      const mongoConnected = mongoose.connection.readyState === 1;
      const aicteKeyConfigured = true;
      const aicte = typeof authService.verifyAicteLoginConfig === 'function'
        ? await authService.verifyAicteLoginConfig()
        : { ok: false, message: 'verifyAicteLoginConfig not available — deploy latest authService.js' };

      return successResponse(
        res,
        {
          jwtConfigured,
          mongoConnected,
          aicteKeyConfigured,
          aicteReachable: Boolean(aicte.ok),
          aicteStatus: aicte.status || null,
          aicteMessage: aicte.message || '',
          aicteUrl: aicte.url || 'https://internship.aicte-india.org/api/loginAuth/loginapi.php',
          readyForStudentLogin: jwtConfigured && mongoConnected && aicteKeyConfigured && aicte.ok,
          readyForAdminLogin: jwtConfigured && mongoConnected,
        },
        'Login diagnostics retrieved'
      );
    } catch (error) {
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * User registration
   * POST /api/auth/register
   */
  async register(req, res) {
    try {
      const userData = req.validatedData;

      const result = await authService.register(userData);

      // Set HTTP-only cookie for web clients
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      };

      res.cookie('token', result.data.token, cookieOptions);

      return successResponse(
        res,
        {
          user: result.data.user,
          token: result.data.token // Always include token for all clients
        },
        result.message,
        201
      );

    } catch (error) {
      console.error('Registration error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * User logout
   * POST /api/auth/logout
   */
  async logout(req, res) {
    try {
      // Clear HTTP-only cookie
      res.clearCookie('token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
      });

      const result = authService.logout();
      return successResponse(res, null, result.message);

    } catch (error) {
      console.error('Logout error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get current user profile
   * GET /api/auth/me
   */
  async getProfile(req, res) {
    try {
      // User is already attached to req by auth middleware
      return successResponse(
        res,
        { user: req.user },
        'Profile retrieved successfully'
      );

    } catch (error) {
      console.error('Get profile error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Update current user profile (aicteProfile fields + name)
   * PUT /api/auth/profile
   */
  async updateProfile(req, res) {
    try {
      const User = require('../models/User');
      const userId = req.user._id;
      const { aicteProfile, name } = req.body;

      const updates = {};
      if (name) updates.name = name;
      if (aicteProfile && typeof aicteProfile === 'object') {
        // Only allow updating aicteProfile sub-fields (deny unknown fields via $set)
        const allowed = [
          'student_uid', 'student_first_name', 'student_last_name',
          'student_email', 'student_contact', 'student_course',
          'student_stream', 'student_year', 'student_city', 'student_state'
        ];
        const filtered = {};
        allowed.forEach(k => {
          if (aicteProfile[k] !== undefined) filtered[k] = aicteProfile[k];
        });
        if (Object.keys(filtered).length > 0) {
          updates.aicteProfile = { ...req.user.aicteProfile, ...filtered };
        }
      }

      if (Object.keys(updates).length === 0) {
        return errorResponse(res, 'No valid fields to update', 400);
      }

      const updated = await User.findByIdAndUpdate(
        userId,
        { $set: updates },
        { new: true, runValidators: true }
      );

      return successResponse(res, { user: updated }, 'Profile updated successfully');

    } catch (error) {
      console.error('Update profile error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Refresh JWT token
   * POST /api/auth/refresh
   */
  async refreshToken(req, res) {
    try {
      const token = req.cookies.token || req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return errorResponse(res, 'No token provided', 401);
      }

      const result = await authService.refreshToken(token);

      // Set new HTTP-only cookie
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      };

      res.cookie('token', result.data.token, cookieOptions);

      return successResponse(
        res,
        {
          user: result.data.user,
          token: result.data.token // Always include token for all clients
        },
        result.message
      );

    } catch (error) {
      console.error('Token refresh error:', error);
      return errorResponse(res, error.message, 401);
    }
  }

  /**
   * Request password reset
   * POST /api/auth/forgot-password
   */
  async forgotPassword(req, res) {
    try {
      const { email, role } = req.validatedData;
      let responseData = { message: 'If an account exists for this email, reset instructions have been sent.' };

      try {
        const result = await authService.generatePasswordResetToken(email, role);

        emailService.sendPasswordResetEmail({
          email: result.data.user.email,
          name: result.data.user.name,
          role: result.data.user.role,
          resetToken: result.data.resetToken
        }).catch((emailError) => {
          console.error('Forgot password email send failed:', emailError.message);
        });

        responseData = { message: result.message };
      } catch (error) {
        if (error.code === 'ROLE_MISMATCH') {
          return errorResponse(res, error.message, 403);
        }

        // Do not leak whether an account exists for this email.
        if (error.message !== 'User not found') {
          throw error;
        }
      }

      return successResponse(
        res,
        responseData,
        'If an account exists for this email, reset instructions have been sent.'
      );

    } catch (error) {
      console.error('Forgot password error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Reset password
   * POST /api/auth/reset-password
   */
  async resetPassword(req, res) {
    try {
      const { resetToken, newPassword, role } = req.validatedData;

      const result = await authService.resetPassword(resetToken, newPassword, role);

      return successResponse(res, null, result.message);

    } catch (error) {
      console.error('Reset password error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Validate token (for client-side token validation)
   * POST /api/auth/validate
   */
  async validateToken(req, res) {
    try {
      const token = req.cookies.token || req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return errorResponse(res, 'No token provided', 401);
      }

      const user = await authService.getUserByToken(token);

      return successResponse(
        res,
        { user, valid: true },
        'Token is valid'
      );

    } catch (error) {
      console.error('Token validation error:', error);
      return errorResponse(res, 'Invalid token', 401);
    }
  }

  /**
   * Change password (authenticated user)
   * POST /api/auth/change-password
   */
  async changePassword(req, res) {
    try {
      const { currentPassword, newPassword } = req.validatedData;
      const userId = req.user._id;

      // Get user with password
      const User = require('../models/User');
      const user = await User.findById(userId).select('+password');

      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      // Verify current password
      const isCurrentPasswordValid = await user.matchPassword(currentPassword);
      if (!isCurrentPasswordValid) {
        return errorResponse(res, 'Current password is incorrect', 400);
      }

      // Update password
      user.password = newPassword;
      await user.save();

      return successResponse(res, null, 'Password changed successfully');

    } catch (error) {
      console.error('Change password error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Set new password (for first-login mentors with mustChangePassword = true)
   * PUT /api/auth/set-password
   */
  async setPassword(req, res) {
    try {
      const { newPassword } = req.body;
      if (!newPassword || newPassword.length < 6) {
        return errorResponse(res, 'Password must be at least 6 characters', 400);
      }

      const User = require('../models/User');
      const user = await User.findById(req.user._id);
      if (!user) return errorResponse(res, 'User not found', 404);

      user.password = newPassword;
      user.mustChangePassword = false;
      await user.save();

      return successResponse(res, null, 'Password set successfully. Please log in with your new password.');
    } catch (error) {
      console.error('Set password error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
}

module.exports = new AuthController();
