const express = require('express');
const mediaController = require('../controllers/mediaController');
const storageService = require('../services/storageService');
const { auth, optionalAuth } = require('../middleware/auth');
const { requireStudent, requireAdminOrSuperadmin, auditAccess } = require('../middleware/rbac');
const { validateFileUpload } = require('../middleware/security');
const Joi = require('joi');

const router = express.Router();

// Get multer upload middleware
const upload = storageService.getMulterConfig();

// Validation schemas
const uploadValidation = Joi.object({
  wellId: Joi.string().optional(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional()
});

/**
 * @route   POST /api/media/upload
 * @desc    Upload image files for well submission
 * @access  Private (Student)
 */
router.post('/upload',
  auth,
  requireStudent,
  (req, res, next) => {
    console.log('[MEDIA] POST /api/media/upload received')
    console.log('[MEDIA] User:', req.user ? req.user._id : 'NO USER')
    console.log('[MEDIA] Content-Type:', req.headers['content-type'])
    next()
  },
  upload.fields([
    { name: 'images', maxCount: 3 },
    { name: 'reel', maxCount: 1 }
  ]),
  validateFileUpload,
  (req, res, next) => {
    // Validate request body
    const { error } = uploadValidation.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.details.map(detail => detail.message).join(', ')
      });
    }
    next();
  },
  auditAccess('upload_media'),
  mediaController.uploadMedia
);

/**
 * @route   GET /api/media/:fileId
 * @desc    Serve media file with authentication
 * @access  Private
 */
router.get('/:fileId',
  auth,
  auditAccess('view_media'),
  mediaController.serveMedia
);

/**
 * @route   DELETE /api/media/:fileId
 * @desc    Delete media file
 * @access  Private (Admin/Superadmin)
 */
router.delete('/:fileId',
  auth,
  requireAdminOrSuperadmin,
  auditAccess('delete_media'),
  mediaController.deleteMedia
);

/**
 * @route   GET /api/media/:fileId/metadata
 * @desc    Get media file metadata
 * @access  Private
 */
router.get('/:fileId/metadata',
  auth,
  auditAccess('view_media_metadata'),
  mediaController.getMediaMetadata
);

/**
 * @route   GET /api/media/provider-info
 * @desc    Get storage provider information
 * @access  Private (Admin/Superadmin)
 */
router.get('/provider-info',
  auth,
  requireAdminOrSuperadmin,
  mediaController.getProviderInfo
);

/**
 * @route   GET /api/media/health
 * @desc    Media service health check
 * @access  Public
 */
router.get('/health',
  mediaController.healthCheck
);

// Error handling middleware for multer
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        error: 'File too large',
        details: `Maximum file size is ${process.env.MAX_FILE_SIZE || '10MB'}`
      });
    } else if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(413).json({
        success: false,
        error: 'Too many files',
        details: `Maximum ${process.env.MAX_FILES_PER_UPLOAD || 5} files allowed`
      });
    } else if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        error: 'Unexpected file field',
        details: 'Only images field is allowed'
      });
    }
  }

  if (error.message.includes('Invalid file type')) {
    return res.status(400).json({
      success: false,
      error: 'Invalid file type',
      details: error.message
    });
  }

  next(error);
});

module.exports = router;