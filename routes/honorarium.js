const express = require('express');
const honorariumController = require('../controllers/honorariumController');
const { validate, validateQuery } = require('../utils/validation');
const { schemas } = require('../utils/validation');
const { auth } = require('../middleware/auth');
const { 
  requireAdminOrSuperadmin,
  requireMentorOrAdmin,
  auditAccess
} = require('../middleware/rbac');
const Joi = require('joi');

const router = express.Router();

// Validation schemas for honorarium routes
const honorariumSchemas = {
  institutionReport: Joi.object({
    institutionId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required()
  })
};

/**
 * @route   GET /api/honorarium/summary
 * @desc    Get honorarium summary for current user
 * @access  Private
 */
router.get('/summary', 
  auth,
  auditAccess('view_honorarium_summary'),
  honorariumController.getHonorariumSummary
);

/**
 * @route   GET /api/honorarium/user/:userId
 * @desc    Get honorarium summary for specific user (admin access)
 * @access  Private (Admin, Superadmin)
 */
router.get('/user/:userId', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('view_user_honorarium'),
  honorariumController.getUserHonorariumSummary
);

/**
 * @route   GET /api/honorarium/institution/:institutionId
 * @desc    Get honorarium report for institution
 * @access  Private (Admin, Superadmin)
 */
router.get('/institution/:institutionId', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('view_institution_honorarium'),
  honorariumController.getInstitutionHonorariumReport
);

/**
 * @route   GET /api/honorarium/system-stats
 * @desc    Get system-wide honorarium statistics
 * @access  Private (Admin, Superadmin)
 */
router.get('/system-stats', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('view_system_honorarium_stats'),
  honorariumController.getSystemHonorariumStats
);

/**
 * @route   POST /api/honorarium/process-pending
 * @desc    Process pending honoraria (batch processing)
 * @access  Private (Admin, Superadmin)
 */
router.post('/process-pending', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('process_pending_honoraria'),
  honorariumController.processPendingHonoraria
);

/**
 * @route   POST /api/honorarium/process-selected
 * @desc    Process pending honoraria for selected students or mentors
 * @access  Private (Admin, Superadmin)
 */
router.post('/process-selected',
  auth,
  requireAdminOrSuperadmin,
  auditAccess('process_pending_honoraria'),
  honorariumController.processSelectedHonoraria
);

/**
 * @route   GET /api/honorarium/export
 * @desc    Export honorarium data (CSV/Excel)
 * @access  Private (Admin, Superadmin)
 */
router.get('/export', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('export_honorarium_data'),
  honorariumController.exportHonorariumData
);

module.exports = router;