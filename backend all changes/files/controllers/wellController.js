const wellService = require('../services/wellService');
const mediaValidationService = require('../services/mediaValidationService');
const duplicateImageService = require('../services/duplicateImageService');
const aiGatewayService = require('../services/aiGatewayService');
const storageService = require('../services/storageService');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');
const { MESSAGES, USER_ROLES } = require('../utils/constants');

class WellController {
  /**
   * Create new well
   * POST /api/wells
   */
  async createWell(req, res) {
    const start = Date.now();
    try {
      const wellData = req.validatedData;
      const studentId = req.user._id;
      console.log('[PERF] createWell: start', {studentId});

      const well = await wellService.createWell(wellData, studentId);

      const duration = Date.now() - start;
      if (duration > 1000) {
        console.warn(`[PERF] createWell total time: ${duration}ms`, {studentId});
      }

      return successResponse(
        res,
        { well },
        MESSAGES.SUCCESS.WELL_CREATED,
        201
      );

    } catch (error) {
      const duration = Date.now() - start;
      console.error(`[PERF] createWell error after ${duration}ms`, error);
      if (error.message.includes('maximum well submission limit')) {
        return errorResponse(res, MESSAGES.ERROR.MAX_WELLS_EXCEEDED, 422);
      }
      if (error.message.includes('No available mentors')) {
        return errorResponse(res, 'No available mentors for your institution. Please contact admin.', 422);
      }
      if (error.message.toLowerCase().includes('duplicate image')) {
        return errorResponse(res, error.message, 422);
      }
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Get wells for current user
   * GET /api/wells
   */
  async getWells(req, res) {
    console.log('🚀 getWells START', { user: req.user?.email, role: req.user?.role });
    try {
      const user = req.user;
      const options = req.validatedQuery;
      console.log('📋 Options:', options);

      let result;

      if (user.role === USER_ROLES.STUDENT) {
        console.log('👨‍🎓 Fetching student wells for:', user._id);
        result = await wellService.getStudentWells(user._id, options);
        console.log('✅ Student wells fetched:', result.wells?.length);
      } else if (user.role === USER_ROLES.MENTOR) {
        console.log('👨‍🏫 Fetching mentor wells for:', user._id);
        result = await wellService.getMentorWells(user._id, options);
        console.log('✅ Mentor wells fetched:', result.wells?.length);
      } else {
        // Admin/Superadmin see ALL wells (pending + approved + rejected)
        console.log('👨‍💼 Fetching all wells (admin), status filter:', options.status || 'none');
        result = await wellService.searchWells(
          { text: options.search, mentorApprovalStatus: options.status },
          options
        );
        console.log('✅ Admin wells fetched:', result.wells?.length);
      }

      console.log('📤 Sending response...');
      return paginatedResponse(
        res,
        result.wells,
        result.pagination,
        'Wells retrieved successfully'
      );

    } catch (error) {
      console.error('❌ Get wells error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get wells for student (mentor/admin access)
   * GET /api/wells/student/:studentId
   */
  async getStudentWells(req, res) {
    try {
      const { studentId } = req.params;
      const options = req.validatedQuery;

      const result = await wellService.getStudentWells(studentId, options, req.user);

      return paginatedResponse(
        res,
        result.wells,
        result.pagination,
        'Student wells retrieved successfully'
      );

    } catch (error) {
      console.error('Get student wells error:', error);
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get wells for mentor (admin access)
   * GET /api/wells/mentor/:mentorId
   */
  async getMentorWells(req, res) {
    try {
      const { mentorId } = req.params;
      const options = req.validatedQuery;

      const result = await wellService.getMentorWells(mentorId, options);

      return paginatedResponse(
        res,
        result.wells,
        result.pagination,
        'Mentor wells retrieved successfully'
      );

    } catch (error) {
      console.error('Get mentor wells error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get well by ID
   * GET /api/wells/:id
   */
  async getWellById(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;
      console.log('🔍 getWellById - Fetching well:', id, 'for user:', user.email);

      const well = await wellService.getWellById(id, user);
      console.log('🔍 getWellById - Well found:', well._id);
      console.log('🔍 getWellById - Well fields:', {
        wellType: well.wellType,
        operationalStatus: well.operationalStatus,
        depth: well.depth,
        waterLevel: well.waterLevel,
        primaryUsage: well.primaryUsage,
        ownership: well.ownership,
        geoLocation: well.geoLocation,
        address: well.address,
        state: well.state,
        district: well.district,
        pincode: well.pincode
      });

      return successResponse(
        res,
        { well },
        'Well retrieved successfully'
      );

    } catch (error) {
      console.error('Get well by ID error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Update well
   * PUT /api/wells/:id
   */
  async updateWell(req, res) {
    try {
      const { id } = req.params;
      const updateData = req.validatedData;
      const user = req.user;

      const well = await wellService.updateWell(id, updateData, user);

      return successResponse(
        res,
        { well },
        MESSAGES.SUCCESS.WELL_UPDATED
      );

    } catch (error) {
      console.error('Update well error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Delete well
   * DELETE /api/wells/:id
   */
  async deleteWell(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;

      await wellService.deleteWell(id, user);

      return successResponse(
        res,
        null,
        'Well deleted successfully'
      );

    } catch (error) {
      console.error('Delete well error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Search wells
   * GET /api/wells/search
   */
  async searchWells(req, res) {
    try {
      const searchParams = req.query;
      const options = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 10,
        sortBy: req.query.sortBy || 'createdAt',
        sortOrder: req.query.sortOrder || 'desc'
      };

      const result = await wellService.searchWells(searchParams, options);

      return paginatedResponse(
        res,
        result.wells,
        result.pagination,
        'Wells search completed'
      );

    } catch (error) {
      console.error('Search wells error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get wells in geographic area
   * GET /api/wells/area
   */
  async getWellsInArea(req, res) {
    try {
      const { longitude, latitude, radius, limit } = req.query;

      if (!longitude || !latitude) {
        return errorResponse(res, 'Longitude and latitude are required', 400);
      }

      const geoQuery = {
        longitude: parseFloat(longitude),
        latitude: parseFloat(latitude),
        radius: radius ? parseInt(radius) : 1000,
        limit: limit ? parseInt(limit) : 100
      };

      const wells = await wellService.getWellsInArea(geoQuery);

      return successResponse(
        res,
        { wells, count: wells.length },
        'Wells in area retrieved successfully'
      );

    } catch (error) {
      console.error('Get wells in area error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get well statistics
   * GET /api/wells/statistics
   */
  async getWellStatistics(req, res) {
    try {
      const filters = {};
      
      // Add filters based on user role
      if (req.user.role === USER_ROLES.STUDENT) {
        filters.studentId = req.user._id;
      } else if (req.user.role === USER_ROLES.MENTOR) {
        filters.mentorId = req.user._id;
      }
      // Admin/Superadmin get all statistics

      const statistics = await wellService.getWellStatistics(filters);

      return successResponse(
        res,
        { statistics },
        'Well statistics retrieved successfully'
      );

    } catch (error) {
      console.error('Get well statistics error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Approve well (mentor, admin, or superadmin)
   * PUT /api/wells/:id/approve
   */
  async approveWell(req, res) {
    try {
      const { id } = req.params;
      const { remarks } = req.body;
      const approverId = req.user._id;
      const approverRole = req.user.role;
      
      console.log('🔍 approveWell - Well ID:', id);
      console.log('🔍 approveWell - Approver ID:', approverId);
      console.log('🔍 approveWell - Approver Role:', approverRole);
      console.log('🔍 approveWell - Approver Email:', req.user.email);
      console.log('🔍 approveWell - Remarks:', remarks);

      const approvalWorkflowService = require('../services/approvalWorkflowService');
      const result = await approvalWorkflowService.approveWell(id, approverId, remarks, approverRole);

      return successResponse(
        res,
        result,
        'Well approved successfully'
      );

    } catch (error) {
      console.error('❌ Approve well error:', error.message);
      console.error('❌ Full error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      if (error.message.includes('already approved') || error.message.includes('already rejected')) {
        return errorResponse(res, error.message, 422);
      }

      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Reject well (mentor, admin, or superadmin)
   * PUT /api/wells/:id/reject
   */
  async rejectWell(req, res) {
    try {
      const { id } = req.params;
      const { remarks } = req.body;
      const rejecterId = req.user._id;
      const rejecterRole = req.user.role;

      const approvalWorkflowService = require('../services/approvalWorkflowService');
      const result = await approvalWorkflowService.rejectWell(id, rejecterId, remarks, rejecterRole);

      return successResponse(
        res,
        result,
        'Well rejected successfully'
      );

    } catch (error) {
      console.error('Reject well error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      if (error.message.includes('already approved') || error.message.includes('already rejected')) {
        return errorResponse(res, error.message, 422);
      }

      if (error.message.includes('Rejection remarks are required')) {
        return errorResponse(res, error.message, 400);
      }

      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Get AI analysis results for well
   * GET /api/wells/:id/ai-analysis
   */
  async getWellAIAnalysis(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;

      const aiAnalysis = await wellService.getWellAIAnalysis(id, user);

      if (!aiAnalysis) {
        return successResponse(
          res,
          { aiAnalysis: null },
          'No AI analysis available for this well'
        );
      }

      return successResponse(
        res,
        { aiAnalysis },
        'AI analysis retrieved successfully'
      );

    } catch (error) {
      console.error('Get AI analysis error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Retry AI analysis for well
   * POST /api/wells/:id/ai-analysis/retry
   */
  async retryAIAnalysis(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;

      const aiAnalysis = await wellService.retryAIAnalysis(id, user);

      return successResponse(
        res,
        { aiAnalysis },
        'AI analysis completed successfully'
      );

    } catch (error) {
      console.error('Retry AI analysis error:', error);
      
      if (error.message === MESSAGES.ERROR.WELL_NOT_FOUND) {
        return errorResponse(res, error.message, 404);
      }
      
      if (error.message === MESSAGES.ERROR.FORBIDDEN) {
        return errorResponse(res, error.message, 403);
      }

      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get pending wells for mentor review
   * GET /api/wells/mentor/:mentorId/pending
   */
  async getPendingWellsForMentor(req, res) {
    try {
      const { mentorId } = req.params;
      const options = req.validatedQuery;
      const user = req.user;

      // Check if user can access this mentor's data
      if (user.role === USER_ROLES.MENTOR && user._id.toString() !== mentorId) {
        return errorResponse(res, MESSAGES.ERROR.FORBIDDEN, 403);
      }

      const approvalWorkflowService = require('../services/approvalWorkflowService');
      const result = await approvalWorkflowService.getPendingWellsForMentor(mentorId, options);

      return paginatedResponse(
        res,
        result.wells,
        result.pagination,
        'Pending wells retrieved successfully'
      );

    } catch (error) {
      console.error('Get pending wells error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get mentor workflow statistics
   * GET /api/wells/mentor/:mentorId/workflow-stats
   */
  async getMentorWorkflowStats(req, res) {
    try {
      const { mentorId } = req.params;
      const user = req.user;

      // Check if user can access this mentor's data
      if (user.role === USER_ROLES.MENTOR && user._id.toString() !== mentorId) {
        return errorResponse(res, MESSAGES.ERROR.FORBIDDEN, 403);
      }

      const approvalWorkflowService = require('../services/approvalWorkflowService');
      const stats = await approvalWorkflowService.getMentorWorkflowStats(mentorId);

      return successResponse(
        res,
        { stats },
        'Workflow statistics retrieved successfully'
      );

    } catch (error) {
      console.error('Get workflow stats error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Bulk approve wells (admin only)
   * POST /api/wells/bulk-approve
   */
  async bulkApproveWells(req, res) {
    try {
      const { wellIds, remarks } = req.body;
      const adminId = req.user._id;

      if (!wellIds || !Array.isArray(wellIds) || wellIds.length === 0) {
        return errorResponse(res, 'wellIds array is required', 400);
      }

      const approvalWorkflowService = require('../services/approvalWorkflowService');
      const result = await approvalWorkflowService.bulkApproveWells(wellIds, adminId, remarks);

      return successResponse(
        res,
        result,
        `Bulk approval completed: ${result.successful.length} successful, ${result.failed.length} failed`
      );

    } catch (error) {
      console.error('Bulk approve wells error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Analyse uploaded well images and return estimated depth + water level.
   *
   * Implements strict 4-step sequential validation:
   *   STEP 1 → Media Type Validation  (JPG/JPEG/PNG only)
   *   STEP 2 → Well Identification    (Python CV – _is_well_image)
   *   STEP 3 → Geo-Tag Validation     (EXIF GPS  OR  browser/mobile form-body GPS)
   *   STEP 4 → Depth & water level estimation (only if steps 1-3 pass)
   *
   * All rejections return:  { status: "rejected", reason: "<toast message>" }
   *
   * POST /api/wells/analyze-images
   */
  async analyzeImages(req, res) {
    try {
      const files = req.files && req.files['images'] ? req.files['images'] : [];
      let imageHashes = [];
      if (files.length !== 3) {
        return res.status(400).json({
          status:  'rejected',
          reason:  'Please upload exactly 3 images for analysis.',
          success: false,
        });
      }

      // GPS coordinates provided by the client (browser geolocation or mobile form-field)
      const { latitude, longitude } = req.body;

      // ═══════════════════════════════════════════════════════════════════════
      // STEP 1 + STEP 3 — Media type & Geo-tag validation (all images)
      // ═══════════════════════════════════════════════════════════════════════
      console.log(`[AnalyzeImages] Running STEP 1 + STEP 3 on ${files.length} image(s)…`);
      const mediaCheck = await mediaValidationService.validateImageFiles(files, latitude, longitude);

      if (!mediaCheck.valid) {
        console.log(`[AnalyzeImages] Validation rejected: ${mediaCheck.reason}`);
        return res.status(422).json({
          status:  'rejected',
          reason:  mediaCheck.reason,
          success: false,
        });
      }
      console.log('[AnalyzeImages] STEP 1 ✅  STEP 3 ✅ – proceeding to save + analyse');

      // Duplicate check (geotag/location primary, image-hash secondary)
      const duplicateCheck = await duplicateImageService.checkUploadedFiles(files, {
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        radiusMeters: 12,
      });
      imageHashes = duplicateCheck.imageHashes || [];
      if (duplicateCheck.isDuplicate) {
        console.log(`[AnalyzeImages] DUPLICATE FAIL: ${duplicateCheck.reason}`);
        return res.status(422).json({
          status:  'rejected',
          reason:  duplicateCheck.reason,
          success: false,
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // Save images to temporary analysis folder
      // ═══════════════════════════════════════════════════════════════════════
      const userId  = req.user._id.toString();
      const folder  = `wells/temp/analysis/${userId}`;
      const uploadMeta = {
        userId,
        purpose:    'analysis',
        uploadedAt: new Date().toISOString(),
      };

      const imageUrls = await Promise.all(
        files.map((file) => storageService.uploadFile(file, folder, uploadMeta))
      );

      // ═══════════════════════════════════════════════════════════════════════
      // STEP 2 & 4 — WELL VERIFICATION VIA PRIVATE AI BACKEND
      // ═══════════════════════════════════════════════════════════════════════
      console.log(`[AnalyzeImages] STEP 2+4 – Forwarding ${files.length} image(s) to AI backend...`);

      const verificationResult = await aiGatewayService.analyzeWellImages(files, {
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude)
      });

      // STEP 2 REJECTION: AI backend determined this is NOT a well
      if (!verificationResult.is_well) {
        console.log('[AnalyzeImages] STEP 2 FAIL – AI backend rejected:', verificationResult.reason);
        return res.status(422).json({
          status: 'rejected',
          reason: verificationResult.reason || 'Uploaded image does not appear to be a well.',
          detected_object: verificationResult.detected_object || 'not_well',
          confidence: verificationResult.confidence || 0,
          perImageAnalysis: verificationResult.per_image_analysis || [],
          rejectedSummary: verificationResult.rejected_summary || [],
          acceptedImages: verificationResult.accepted_images || 0,
          rejectedImages: verificationResult.rejected_images || 0,
          success: false,
        });
      }

      // STEP 4 — Return AI backend-verified result with measurements
      console.log('[AnalyzeImages] STEP 2 ✅  STEP 4 ✅ – AI backend verification passed');
      return successResponse(
        res,
        {
          status:               'approved',
          latitude:             parseFloat(latitude)  || null,
          longitude:            parseFloat(longitude) || null,
          depth:                verificationResult.estimated_depth_meters ?? null,
          waterLevel:           verificationResult.water_level_meters ?? null,
          waterLevelCategory:   verificationResult.water_level || null,
          depthRange:           verificationResult.depth_range || null,
          waterLevelRange:      verificationResult.water_level_range || null,
          confidenceDepth:      verificationResult.confidence_depth ?? verificationResult.confidence,
          confidenceWaterLevel: verificationResult.confidence_water ?? verificationResult.confidence,
          overallAccuracy:      verificationResult.confidence,
          wellType:             verificationResult.well_type || 'verified_by_ai_backend',
          imagesAnalysed:       verificationResult.images_analyzed || files.length,
          perImageAnalysis:     verificationResult.per_image_analysis || [],
          accuracyNote:         verificationResult.remarks || 'Well verified by AI backend',
          imageUrls,
          imageHashes,
          aiVerification: {
            model: verificationResult.model || verificationResult.model_used || 'private-ai-backend',
            confidence: verificationResult.confidence,
            timestamp: verificationResult.timestamp || verificationResult.metadata?.analysis_timestamp,
            estimator_version: verificationResult.metadata?.estimator_version,
            source: verificationResult.source
          }
        },
        'AI backend analysis complete - Well approved',
        200
      );

    } catch (error) {
      console.error('[AnalyzeImages] Error:', error.message);
      const statusCode = error.statusCode || 500;
      return errorResponse(res, error.message, statusCode);
    }
  }
}

module.exports = new WellController();
