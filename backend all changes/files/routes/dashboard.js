const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { validate, validateQuery } = require('../utils/validation');
const { auth } = require('../middleware/auth');
const { 
  requireStudent,
  requireMentor, 
  requireAdminOrSuperadmin,
  requireMentorOrAdmin,
  auditAccess
} = require('../middleware/rbac');
const Joi = require('joi');

const router = express.Router();

// Validation schemas for dashboard routes
const dashboardSchemas = {
  exportQuery: Joi.object({
    type: Joi.string().valid('wells', 'users', 'honorarium').required(),
    format: Joi.string().valid('json', 'csv').default('json'),
    state: Joi.string().max(100),
    district: Joi.string().max(100),
    wellType: Joi.string().valid('stepwell', 'dug', 'ring-well', 'open-well', 'artesian'),
    status: Joi.string().valid('pending', 'approved', 'rejected'),
    role: Joi.string().valid('student', 'mentor', 'admin', 'superadmin'),
    institutionId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/),
    isActive: Joi.boolean(),
    userRole: Joi.string().valid('student', 'mentor'),
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate'))
  }),

  adminFilters: Joi.object({
    state: Joi.string().max(100),
    district: Joi.string().max(100),
    institutionId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/),
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate'))
  }),

  studentQuery: Joi.object({
    studentId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/)
  }),

  mentorQuery: Joi.object({
    mentorId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/)
  })
};

/**
 * @route   GET /api/dashboard/student
 * @desc    Get student dashboard data
 * @access  Private (Student, Admin, Superadmin)
 */
router.get('/student', 
  auth,
  validateQuery(dashboardSchemas.studentQuery),
  auditAccess('view_student_dashboard'),
  dashboardController.getStudentDashboard
);

/**
 * @route   GET /api/dashboard/mentor
 * @desc    Get mentor dashboard data
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/mentor', 
  auth,
  validateQuery(dashboardSchemas.mentorQuery),
  auditAccess('view_mentor_dashboard'),
  dashboardController.getMentorDashboard
);

/**
 * @route   GET /api/dashboard/admin
 * @desc    Get admin analytics dashboard
 * @access  Private (Admin, Superadmin)
 */
router.get('/admin', 
  auth, 
  requireAdminOrSuperadmin,
  validateQuery(dashboardSchemas.adminFilters),
  auditAccess('view_admin_analytics'),
  dashboardController.getAdminAnalytics
);

/**
 * @route   GET /api/dashboard/geographic
 * @desc    Get geographic distribution of wells
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/geographic', 
  auth, 
  requireMentorOrAdmin,
  auditAccess('view_geographic_distribution'),
  dashboardController.getGeographicDistribution
);

/**
 * @route   GET /api/dashboard/well-types
 * @desc    Get well type distribution
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/well-types', 
  auth, 
  requireMentorOrAdmin,
  auditAccess('view_well_type_distribution'),
  dashboardController.getWellTypeDistribution
);

/**
 * @route   GET /api/dashboard/financial
 * @desc    Get financial summary
 * @access  Private (Admin, Superadmin)
 */
router.get('/financial', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('view_financial_summary'),
  dashboardController.getFinancialSummary
);

/**
 * @route   GET /api/dashboard/timeline
 * @desc    Get timeline data for progress tracking
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/timeline', 
  auth, 
  requireMentorOrAdmin,
  auditAccess('view_timeline_data'),
  dashboardController.getTimelineData
);

/**
 * @route   GET /api/dashboard/performance
 * @desc    Get performance metrics
 * @access  Private (Admin, Superadmin)
 */
router.get('/performance', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('view_performance_metrics'),
  dashboardController.getPerformanceMetrics
);

/**
 * @route   GET /api/dashboard/export
 * @desc    Export dashboard data (CSV/JSON)
 * @access  Private (Admin, Superadmin)
 */
router.get('/export', 
  auth, 
  requireAdminOrSuperadmin,
  validateQuery(dashboardSchemas.exportQuery),
  auditAccess('export_dashboard_data'),
  dashboardController.exportData
);

/**
 * @route   GET /api/dashboard/health
 * @desc    Get system health status
 * @access  Private (Admin, Superadmin)
 */
router.get('/health', 
  auth, 
  requireAdminOrSuperadmin,
  auditAccess('view_system_health'),
  dashboardController.getSystemHealth
);

module.exports = router;