const express = require('express');
const authController = require('../controllers/authController');
const { validate } = require('../utils/validation');
const { schemas } = require('../utils/validation');
const { auth } = require('../middleware/auth');
const { ensureDatabase } = require('../middleware/ensureDatabase');
const Joi = require('joi');

const router = express.Router();

// Additional validation schemas for auth routes
const authSchemas = {
  forgotPassword: Joi.object({
    email: Joi.string().email().required(),
    role: Joi.string().valid('student', 'mentor').required()
  }),
  
  resetPassword: Joi.object({
    resetToken: Joi.string().required(),
    newPassword: Joi.string().min(8).required(),
    role: Joi.string().valid('student', 'mentor').required()
  }),
  
  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(3).required()
  })
};

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', ensureDatabase, validate(schemas.userLogin), authController.login);

/**
 * @route   GET /api/auth/login-diagnostics
 * @desc    Check JWT + AICTE config for student login (no secrets exposed)
 * @access  Public
 */
router.get('/login-diagnostics', authController.getLoginDiagnostics.bind(authController));

/**
 * @route   POST /api/auth/register
 * @desc    Register new user (DISABLED - Students must use AICTE login)
 * @access  Admin only
 */
// STUDENT REGISTRATION DISABLED - Only admin can create mentor/admin accounts
// router.post('/register', validate(schemas.userRegistration), authController.register);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Public
 */
router.post('/logout', authController.logout);

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', auth, authController.getProfile);

/**
 * @route   PUT /api/auth/profile
 * @desc    Update current user profile (aicteProfile fields)
 * @access  Private
 */
router.put('/profile', auth, authController.updateProfile);

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh JWT token
 * @access  Public
 */
router.post('/refresh', authController.refreshToken);

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset
 * @access  Public
 */
router.post('/forgot-password', validate(authSchemas.forgotPassword), authController.forgotPassword);

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post('/reset-password', validate(authSchemas.resetPassword), authController.resetPassword);

/**
 * @route   POST /api/auth/validate
 * @desc    Validate JWT token
 * @access  Public
 */
router.post('/validate', authController.validateToken);

/**
 * @route   POST /api/auth/change-password
 * @desc    Change password (authenticated user)
 * @access  Private
 */
router.post('/change-password', auth, validate(authSchemas.changePassword), authController.changePassword);

/**
 * @route   PUT /api/auth/set-password
 * @desc    Set new password on first login (clears mustChangePassword flag)
 * @access  Private
 */
router.put('/set-password', auth, authController.setPassword);

module.exports = router;