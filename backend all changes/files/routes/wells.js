const express = require('express');
const wellController = require('../controllers/wellController');
const storageService = require('../services/storageService');
const { validate, validateQuery } = require('../utils/validation');
const { schemas } = require('../utils/validation');
const { auth } = require('../middleware/auth');
const { 
  requireStudent, 
  requireMentor, 
  requireAdminOrSuperadmin,
  requireMentorOrAdmin,
  requireOwnership,
  validateBusinessRules,
  auditAccess
} = require('../middleware/rbac');
const { validateCoordinates } = require('../middleware/security');
const Joi = require('joi');

const router = express.Router();

// Additional validation schemas for well routes
const wellSchemas = {
  wellUpdate: Joi.object({
    wellName: Joi.string().max(150).allow(''),
    address: Joi.string().min(10).max(500),
    state: Joi.string().min(2).max(100),
    district: Joi.string().min(2).max(100),
    urbanArea: Joi.string().max(100).allow(''),
    pincode: Joi.string().pattern(/^[1-9][0-9]{5}$/),
    operationalStatus: Joi.string().valid('functional', 'non-functional', 'partially-functional'),
    depth: Joi.number().positive().max(1000),
    waterLevel: Joi.number().positive().max(1000),
    wellType: Joi.string().valid('stepwell', 'dug', 'ring-well', 'open-well', 'artesian'),
    primaryUsage: Joi.string().valid('domestic', 'irrigation', 'industrial', 'commercial'),
    ownership: Joi.string().valid('private', 'community', 'government'),
    lastMaintenance: Joi.date().max('now'),
    riskIndicators: Joi.array().items(
      Joi.string().valid('pollution', 'encroachment', 'industrial', 'waste')
    ).max(4),
    communityNotes: Joi.string().max(1000),
    images: Joi.array().items(Joi.string()).min(1).max(3),
    latitude: Joi.number().min(6.4627).max(35.5137),
    longitude: Joi.number().min(68.1097).max(97.4152)
  }),

  approvalAction: Joi.object({
    remarks: Joi.string().max(500).allow('')
  }),

  rejectionAction: Joi.object({
    remarks: Joi.string().min(10).max(500).required()
  }),

  bulkApproval: Joi.object({
    wellIds: Joi.array().items(Joi.string().pattern(/^[0-9a-fA-F]{24}$/)).min(1).max(50).required(),
    remarks: Joi.string().max(500).allow('')
  })
};

/**
 * @route   POST /api/wells/analyze-images
 * @desc    Upload exactly 3 well images, run AI depth/water-level estimation,
 *          and return the auto-filled values + image URLs for reuse at
 *          well-creation time (no second upload required).
 * @access  Private (Student)
 */
router.post('/analyze-images',
  auth,
  requireStudent,
  storageService.getMulterConfig().fields([{ name: 'images', maxCount: 3 }]),
  wellController.analyzeImages
);

/**
 * @route   POST /api/wells
 * @desc    Create new well (students only)
 * @access  Private (Student)
 */
router.post('/', 
  auth, 
  requireStudent, 
  validateBusinessRules('submit_well'),
  validate(schemas.wellSubmission),
  validateCoordinates,
  auditAccess('create_well'),
  wellController.createWell
);

/**
 * @route   GET /api/wells
 * @desc    Get wells for current user
 * @access  Private
 */
router.get('/', 
  auth, 
  validateQuery(schemas.pagination),
  wellController.getWells
);

/**
 * @route   GET /api/wells/search
 * @desc    Search wells with filters
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/search', 
  auth, 
  requireMentorOrAdmin,
  wellController.searchWells
);

/**
 * @route   GET /api/wells/area
 * @desc    Get wells in geographic area
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/area', 
  auth, 
  wellController.getWellsInArea
);

/**
 * @route   GET /api/wells/statistics
 * @desc    Get well statistics
 * @access  Private
 */
router.get('/statistics', 
  auth,
  wellController.getWellStatistics
);

/**
 * @route   GET /api/wells/student/:studentId
 * @desc    Get wells for specific student (mentor/admin access)
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/student/:studentId', 
  auth, 
  requireMentorOrAdmin,
  validateQuery(schemas.pagination),
  auditAccess('view_student_wells'),
  wellController.getStudentWells
);

/**
 * @route   GET /api/wells/mentor/:mentorId
 * @desc    Get wells for specific mentor (admin access)
 * @access  Private (Admin, Superadmin)
 */
router.get('/mentor/:mentorId', 
  auth, 
  requireAdminOrSuperadmin,
  validateQuery(schemas.pagination),
  auditAccess('view_mentor_wells'),
  wellController.getMentorWells
);

/**
 * @route   GET /api/wells/:id
 * @desc    Get well by ID
 * @access  Private (Owner or Admin)
 */
router.get('/:id', 
  auth,
  auditAccess('view_well'),
  wellController.getWellById
);

/**
 * @route   PUT /api/wells/:id
 * @desc    Update well
 * @access  Private (Owner or Admin)
 */
router.put('/:id', 
  auth, 
  validate(wellSchemas.wellUpdate),
  validateCoordinates,
  auditAccess('update_well'),
  wellController.updateWell
);

/**
 * @route   DELETE /api/wells/:id
 * @desc    Delete well
 * @access  Private (Owner or Admin)
 */
router.delete('/:id', 
  auth,
  auditAccess('delete_well'),
  wellController.deleteWell
);

/**
 * @route   PUT /api/wells/:id/approve
 * @desc    Approve well (mentor, admin, or superadmin)
 * @access  Private (Mentor/Admin/Superadmin)
 */
router.put('/:id/approve', 
  auth, 
  requireMentorOrAdmin,
  validate(wellSchemas.approvalAction),
  auditAccess('approve_well'),
  wellController.approveWell
);

/**
 * @route   PUT /api/wells/:id/reject
 * @desc    Reject well (mentor, admin, or superadmin)
 * @access  Private (Mentor/Admin/Superadmin)
 */
router.put('/:id/reject', 
  auth, 
  requireMentorOrAdmin,
  validate(wellSchemas.rejectionAction),
  auditAccess('reject_well'),
  wellController.rejectWell
);

/**
 * @route   GET /api/wells/:id/ai-analysis
 * @desc    Get AI analysis results for well
 * @access  Private (Owner, Mentor, Admin)
 */
router.get('/:id/ai-analysis', 
  auth,
  auditAccess('view_ai_analysis'),
  wellController.getWellAIAnalysis
);

/**
 * @route   POST /api/wells/:id/ai-analysis/retry
 * @desc    Retry AI analysis for well
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.post('/:id/ai-analysis/retry', 
  auth, 
  requireMentorOrAdmin,
  auditAccess('retry_ai_analysis'),
  wellController.retryAIAnalysis
);

/**
 * @route   GET /api/wells/mentor/:mentorId/pending
 * @desc    Get pending wells for mentor review
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/mentor/:mentorId/pending', 
  auth, 
  requireMentorOrAdmin,
  validateQuery(schemas.pagination),
  auditAccess('view_pending_wells'),
  wellController.getPendingWellsForMentor
);

/**
 * @route   GET /api/wells/mentor/:mentorId/workflow-stats
 * @desc    Get approval workflow statistics for mentor
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.get('/mentor/:mentorId/workflow-stats', 
  auth, 
  requireMentorOrAdmin,
  auditAccess('view_workflow_stats'),
  wellController.getMentorWorkflowStats
);

/**
 * @route   POST /api/wells/bulk-approve
 * @desc    Bulk approve wells (admin only)
 * @access  Private (Admin, Superadmin)
 */
router.post('/bulk-approve', 
  auth, 
  requireAdminOrSuperadmin,
  validate(wellSchemas.bulkApproval),
  auditAccess('bulk_approve_wells'),
  wellController.bulkApproveWells
);

module.exports = router;