const Well = require('../models/Well');
const User = require('../models/User');
const businessRulesService = require('./businessRulesService');
const aiAnalysisService = require('./aiAnalysisService');
const notificationService = require('./notificationService');
const duplicateImageService = require('./duplicateImageService');
const mentorWellAccessService = require('./mentorWellAccessService');
const { BUSINESS_RULES, APPROVAL_STATUS, USER_ROLES, MESSAGES } = require('../utils/constants');
const { usersInstitutionsMatch } = require('../utils/institutionId');

class WellService {
  isAIApprovalRequired() {
    return true;
  }

  validateAIApproval(aiVerification = null, imageCount = 0) {
    if (!this.isAIApprovalRequired()) {
      return;
    }

    if (!aiVerification || typeof aiVerification !== 'object') {
      throw new Error('AI analysis is pending. Please complete image analysis before submission.');
    }

    const verified = aiVerification.verified === true;
    const status = String(aiVerification.status || '').toLowerCase();
    const confidence = Number(aiVerification.confidence);
    const analyzedCount = Number(aiVerification.imagesAnalysed);

    if (!verified || status !== 'approved') {
      throw new Error('AI analysis is pending. Please complete image analysis before submission.');
    }

    if (!Number.isFinite(confidence) || confidence <= 0) {
      throw new Error('AI analysis is invalid. Please retry image analysis and submit again.');
    }

    if (Number.isFinite(analyzedCount) && imageCount > 0 && analyzedCount < imageCount) {
      throw new Error('AI analysis is incomplete for uploaded images. Please re-run analysis.');
    }
  }

  buildStoredAIVerification(aiVerification = {}, wellData = {}) {
    if (!aiVerification || typeof aiVerification !== 'object') {
      return null;
    }

    const estimatedDepth = Number(aiVerification.estimatedDepth);
    const waterLevelMeters = Number(aiVerification.waterLevelMeters ?? wellData.waterLevel);

    return {
      verified: aiVerification.verified === true,
      status: String(aiVerification.status || 'pending').toLowerCase(),
      confidence: Number.isFinite(Number(aiVerification.confidence)) ? Number(aiVerification.confidence) : undefined,
      estimatedDepth: Number.isFinite(estimatedDepth) ? estimatedDepth : undefined,
      waterLevel: this.categorizeWaterLevel(waterLevelMeters, estimatedDepth),
      waterLevelPercentage: (
        Number.isFinite(estimatedDepth) && estimatedDepth > 0 && Number.isFinite(waterLevelMeters)
      )
        ? Math.max(0, Math.min(100, (waterLevelMeters / estimatedDepth) * 100))
        : undefined,
      confidenceDepth: Number.isFinite(Number(aiVerification.confidenceDepth)) ? Number(aiVerification.confidenceDepth) : undefined,
      confidenceWater: Number.isFinite(Number(aiVerification.confidenceWater)) ? Number(aiVerification.confidenceWater) : undefined,
      remarks: String(aiVerification.remarks || ''),
      model: String(aiVerification.model || 'private-ai-backend'),
      verificationDate: aiVerification.verificationDate ? new Date(aiVerification.verificationDate) : new Date(),
    };
  }

  categorizeWaterLevel(waterLevelMeters, depthMeters) {
    if (!Number.isFinite(waterLevelMeters) || !Number.isFinite(depthMeters) || depthMeters <= 0) {
      return 'unknown';
    }
    const percentage = (waterLevelMeters / depthMeters) * 100;
    if (percentage < 30) return 'low';
    if (percentage < 70) return 'medium';
    return 'high';
  }

  /**
   * Create a new well record
   * @param {Object} wellData - Well data
   * @param {String} studentId - Student ID
   * @returns {Object} Created well
   */
  async createWell(wellData, studentId) {
    const start = Date.now();
    try {
      this.validateAIApproval(wellData.aiVerification, Array.isArray(wellData.images) ? wellData.images.length : 0);

      const storedAIVerification = this.buildStoredAIVerification(wellData.aiVerification, wellData);
      if (storedAIVerification) {
        wellData.aiAnalysis = {
          ...(wellData.aiAnalysis || {}),
          ollamaVerification: storedAIVerification,
        };
      }
      delete wellData.aiVerification;

      const normalizedImageHashes = duplicateImageService.normalizeHashes(wellData.imageHashes || []);
      if (normalizedImageHashes.length > 0) {
        const duplicateByHash = await duplicateImageService.findExistingWellByHashes(normalizedImageHashes);
        if (duplicateByHash) {
          throw new Error('Duplicate image detected: this well photo already exists in submitted records');
        }
      }

      const latForDuplicateCheck = Number(wellData?.latitude ?? wellData?.geoLocation?.coordinates?.[1]);
      const lngForDuplicateCheck = Number(wellData?.longitude ?? wellData?.geoLocation?.coordinates?.[0]);
      const duplicateByCoordinates = await duplicateImageService.findExistingWellByCoordinates(
        latForDuplicateCheck,
        lngForDuplicateCheck,
        { radiusMeters: 12 }
      );
      if (duplicateByCoordinates) {
        throw new Error('Duplicate image/location detected: a well already exists near this geotag location');
      }

      const normalizedImageGeoTags = this.normalizeImageGeoTags(wellData.imageGeoTags, wellData.images);
      const fallbackLat = Number(wellData?.latitude ?? wellData?.geoLocation?.coordinates?.[1]);
      const fallbackLng = Number(wellData?.longitude ?? wellData?.geoLocation?.coordinates?.[0]);
      const firstImageGeoTag = normalizedImageGeoTags[0] || null;
      const resolvedLat = Number.isFinite(firstImageGeoTag?.lat) ? firstImageGeoTag.lat : fallbackLat;
      const resolvedLng = Number.isFinite(firstImageGeoTag?.lng) ? firstImageGeoTag.lng : fallbackLng;

      if (normalizedImageGeoTags.length > 0) {
        wellData.imageGeoTags = normalizedImageGeoTags;
      } else if (Number.isFinite(resolvedLat) && Number.isFinite(resolvedLng)) {
        // Fallback: persist at least one geotag record from well-level coordinates.
        wellData.imageGeoTags = [{
          lat: resolvedLat,
          lng: resolvedLng,
          index: 1,
          source: 'device',
        }];
      }

      if (Number.isFinite(resolvedLat) && Number.isFinite(resolvedLng)) {
        // Keep canonical well coordinates in sync with first verified image geotag.
        wellData.latitude = resolvedLat;
        wellData.longitude = resolvedLng;
      }

      if (!String(wellData.wellName || '').trim()) {
        wellData.wellName = this.deriveWellName(wellData);
      }

      wellData.imageHashes = normalizedImageHashes;

      // Default lastMaintenance to today if not supplied by client
      if (!wellData.lastMaintenance) {
        wellData.lastMaintenance = new Date();
      }

      // Comprehensive validation using business rules service
      const t1 = Date.now();
      const validation = await businessRulesService.validateCompleteWellSubmission(wellData, studentId);
      const t2 = Date.now();
      if (t2-t1 > 500) console.warn(`[PERF] validateCompleteWellSubmission: ${t2-t1}ms`);
      if (!validation.valid) {
        const error = new Error(validation.errors.join('; '));
        error.validationErrors = validation.errors;
        error.warnings = validation.warnings;
        throw error;
      }

      // Get student to assign mentor
      const t3 = Date.now();
      const student = await User.findById(studentId);
      const t4 = Date.now();
      if (t4-t3 > 300) console.warn(`[PERF] User.findById: ${t4-t3}ms`);
      if (!student || student.role !== USER_ROLES.STUDENT) {
        throw new Error('Invalid student');
      }

      // Find available mentor for the student's institution
      const t5 = Date.now();
      
      // Prefer the student's pre-assigned mentor if they have capacity
      let assignedMentor = null;
      let mentorUnavailableReason = null;
      
      if (student.mentorId) {
        const preMentor = await User.findById(student.mentorId);
        if (preMentor) {
          const sameInstitution = usersInstitutionsMatch(student, preMentor);
          const assignedCount = preMentor.assignedStudents?.length || 0;
          const studentAlreadyAssigned = (preMentor.assignedStudents || []).some(
            (id) => String(id) === String(studentId)
          );

          if (!sameInstitution) {
            console.warn(`[WellService] Pre-assigned mentor ${preMentor.email} is from different institution!`);
            console.warn(`[WellService]   Student: "${student.institutionId}" / "${student.institutionName}" vs Mentor: "${preMentor.institutionId}" / "${preMentor.institutionName}"`);
            mentorUnavailableReason = 'Your assigned mentor belongs to a different institution';
          } else if (!preMentor.isActive) {
            mentorUnavailableReason = 'Your assigned mentor is currently inactive';
          } else if (assignedCount >= BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR && !studentAlreadyAssigned) {
            mentorUnavailableReason = 'Your assigned mentor has reached maximum student capacity';
          } else {
            // All checks passed - use pre-assigned mentor
            assignedMentor = preMentor;
            console.log(`[WellService] Using pre-assigned mentor: ${preMentor.email}`);
          }
          
          if (mentorUnavailableReason) {
            console.log(`[WellService] Pre-assigned mentor unavailable: ${mentorUnavailableReason}`);
          }
        } else {
          console.warn(`[WellService] Pre-assigned mentor ${student.mentorId} not found in database`);
          mentorUnavailableReason = 'Your assigned mentor was not found';
        }
      }
      
      // If pre-assigned mentor is unavailable, find another available mentor from same institution
      if (!assignedMentor) {
        const availableMentors = await User.findAvailableMentors();
        const institutionMentors = availableMentors.filter(
          (mentor) => usersInstitutionsMatch(student, mentor)
        );

        console.log(`[WellService] Student institutionId: "${student.institutionId}" / "${student.institutionName}"`);
        console.log(`[WellService] Available mentors in institution: ${institutionMentors.length}`);

        if (institutionMentors.length === 0) {
          // Better error message based on whether student had a mentor assigned
          if (student.mentorId && mentorUnavailableReason) {
            throw new Error(`${mentorUnavailableReason}. No other available mentors found in your institution. Please contact admin.`);
          }
          throw new Error('No available mentors for your institution. Please contact admin.');
        }
        
        // Auto-assign to an available mentor from the same institution
        assignedMentor = institutionMentors[0];
        console.log(`[WellService] Auto-assigned to available mentor: ${assignedMentor.email}`);
      }
      
      const t6 = Date.now();
      if (t6-t5 > 300) console.warn(`[PERF] mentor lookup: ${t6-t5}ms`);

      const highConfidenceDuplicates = validation.duplicateAnalysis?.highConfidence || [];
      const hasHighConfidenceDuplicate = highConfidenceDuplicates.length > 0;

      // Create well record
      const well = new Well({
        ...wellData,
        studentId,
        mentorId: assignedMentor._id,
        geoLocation: {
          type: 'Point',
          coordinates: [wellData.longitude, wellData.latitude]
        },
        mentorApprovalStatus: APPROVAL_STATUS.PENDING,
        isDuplicate: hasHighConfidenceDuplicate,
        ...(hasHighConfidenceDuplicate ? {
          duplicateOf: highConfidenceDuplicates[0]._id,
        } : {})
      });

      const t7 = Date.now();
      const savedWell = await well.save();
      const t8 = Date.now();
      if (t8-t7 > 300) console.warn(`[PERF] well.save: ${t8-t7}ms`);

      // Update student's well count
      const t9 = Date.now();
      await User.findByIdAndUpdate(studentId, {
        $inc: { wellsSubmitted: 1 }
      });
      const t10 = Date.now();
      if (t10-t9 > 200) console.warn(`[PERF] User.findByIdAndUpdate (student): ${t10-t9}ms`);

      // Add student to mentor's assigned students if not already assigned
      const t11 = Date.now();
      await User.findByIdAndUpdate(assignedMentor._id, {
        $addToSet: { assignedStudents: studentId }
      });
      const t12 = Date.now();
      if (t12-t11 > 200) console.warn(`[PERF] User.findByIdAndUpdate (mentor): ${t12-t11}ms`);

      // Populate references for response
      const t13 = Date.now();
      const populatedWell = await Well.findById(savedWell._id)
        .populate('studentId', 'name email institutionId')
        .populate('mentorId', 'name email');
      const t14 = Date.now();
      if (t14-t13 > 300) console.warn(`[PERF] Well.findById(populate): ${t14-t13}ms`);

      // Include validation warnings in response
      if (validation.warnings && validation.warnings.length > 0) {
        populatedWell.validationWarnings = validation.warnings;
      }

      // Include duplicate analysis in response
      if (validation.duplicateAnalysis) {
        populatedWell.duplicateAnalysis = validation.duplicateAnalysis;
      }

      const total = Date.now() - start;
      if (total > 1000) console.warn(`[PERF] createWellService total: ${total}ms`);

      // Send notification to mentor about new well submission
      await notificationService.notifyMentorOfWellSubmission(
        savedWell._id,
        studentId,
        assignedMentor._id
      );

      return populatedWell;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Normalizes image geotags from web/mobile payloads.
   * Accepts {lat,lng} or {latitude,longitude} and removes invalid points.
   */
  normalizeImageGeoTags(imageGeoTags = [], images = []) {
    const maxImageCount = Array.isArray(images) ? images.length : 0;

    const normalized = Array.isArray(imageGeoTags)
      ? imageGeoTags
          .map((tag, index) => {
            const lat = Number(tag?.lat ?? tag?.latitude);
            const lng = Number(tag?.lng ?? tag?.longitude);

            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
              return null;
            }

            return {
              lat,
              lng,
              timestamp: tag?.timestamp ? String(tag.timestamp) : '',
              index: Number.isInteger(tag?.index) ? tag.index : index + 1,
              source: tag?.source === 'exif' ? 'exif' : 'device',
            };
          })
          .filter(Boolean)
      : [];

    if (normalized.length > 0) {
      const filteredByIndex = maxImageCount > 0
        ? normalized.filter((tag) => tag.index >= 1 && tag.index <= maxImageCount)
        : normalized;

      // Some clients can send stale indexes after image reorder/remove.
      // If all valid points were dropped only due to index mismatch, keep by position.
      const filteredToImageCount = (
        maxImageCount > 0 &&
        filteredByIndex.length === 0 &&
        normalized.length > 0
      )
        ? normalized.slice(0, maxImageCount)
        : filteredByIndex;

      const deduped = [];
      const seenIndexes = new Set();
      filteredToImageCount
        .sort((a, b) => a.index - b.index)
        .forEach((tag) => {
          if (!seenIndexes.has(tag.index)) {
            seenIndexes.add(tag.index);
            deduped.push(tag);
          }
        });

      return deduped.map((tag, idx) => ({
        ...tag,
        index: idx + 1,
      }));
    }

    // Last-resort fallback from image-level location metadata (mainly mobile/offline flows).
    if (!Array.isArray(images) || images.length === 0) {
      return [];
    }

    return images
      .map((image, index) => {
        const lat = Number(image?.location?.latitude);
        const lng = Number(image?.location?.longitude);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return null;
        }

        return {
          lat,
          lng,
          timestamp: image?.timestamp ? String(image.timestamp) : '',
          index: Number.isInteger(image?.index) ? image.index : index + 1,
          source: image?.gpsSource === 'exif' ? 'exif' : 'device',
        };
      })
      .filter(Boolean)
      .slice(0, maxImageCount > 0 ? maxImageCount : undefined)
      .map((tag, idx) => ({
        ...tag,
        index: idx + 1,
      }));
  }

  deriveWellName(wellData = {}) {
    const district = String(wellData.district || '').trim();
    const address = String(wellData.address || '').trim();
    const base = address ? address.split(',')[0].trim() : '';

    if (base) {
      return base.slice(0, 150);
    }
    if (district) {
      return `Well - ${district}`.slice(0, 150);
    }
    return 'Well'.slice(0, 150);
  }

  /**
   * Get wells for a student
   * @param {String} studentId - Student ID
   * @param {Object} options - Query options
   * @returns {Object} Wells with pagination
   */
  async getStudentWells(studentId, options = {}, user = null) {
    try {
      // Ensure studentId is properly converted to ObjectId if needed
      const mongoose = require('mongoose');
      let queryStudentId = studentId;
      
      if (typeof studentId === 'string' && mongoose.Types.ObjectId.isValid(studentId)) {
        queryStudentId = new mongoose.Types.ObjectId(studentId);
      }

      if (user?.role === USER_ROLES.MENTOR) {
        const mentorId = String(user._id);
        const [student, mentorHasStudent, mentorHasWell] = await Promise.all([
          User.findOne({ _id: queryStudentId, role: USER_ROLES.STUDENT }).select('mentorId').lean(),
          User.exists({ _id: user._id, role: USER_ROLES.MENTOR, assignedStudents: queryStudentId }),
          Well.exists({ studentId: queryStudentId, mentorId: user._id })
        ]);
        const studentMentorId = student?.mentorId ? String(student.mentorId) : '';
        if (studentMentorId !== mentorId && !mentorHasStudent && !mentorHasWell) {
          throw new Error(MESSAGES.ERROR.FORBIDDEN);
        }
      }
      
      const {
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        status
      } = options;

      const query = { studentId: queryStudentId };
      
      if (status) {
        query.mentorApprovalStatus = status;
      }

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };


      const queryStart = Date.now();
      const wells = await Well.find(query)
        .populate('mentorId', 'name email')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .maxTimeMS(5000); // 5 seconds max
      const total = await Well.countDocuments(query).maxTimeMS(5000);
      const queryDuration = Date.now() - queryStart;
      if (queryDuration > 2000) {
        console.warn(`[PERF] getStudentWells slow query: ${queryDuration}ms`, {query, options});
      }

      return {
        wells,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Get wells assigned to a mentor
   * @param {String} mentorId - Mentor ID
   * @param {Object} options - Query options
   * @returns {Object} Wells with pagination
   */
  async getMentorWells(mentorId, options = {}) {
    try {
      const {
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        status
      } = options;

      const { wellQuery } = await mentorWellAccessService.getMentorScope(mentorId);
      const query = { ...wellQuery };
      
      if (status) {
        query.mentorApprovalStatus = status;
      }

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };


      const queryStart = Date.now();
      const wells = await Well.find(query)
        .populate('studentId', 'name email institutionId')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .maxTimeMS(5000);
      const total = await Well.countDocuments(query).maxTimeMS(5000);
      const queryDuration = Date.now() - queryStart;
      if (queryDuration > 2000) {
        console.warn(`[PERF] getMentorWells slow query: ${queryDuration}ms`, {query, options});
      }

      return {
        wells,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Get well by ID with access control
   * @param {String} wellId - Well ID
   * @param {Object} user - Current user
   * @returns {Object} Well record
   */
  async getWellById(wellId, user) {
    try {
      const well = await Well.findById(wellId)
        .populate('studentId', 'name email institutionId mentorId')
        .populate('mentorId', 'name email');

      if (!well) {
        throw new Error(MESSAGES.ERROR.WELL_NOT_FOUND);
      }

      // Check access permissions
      let hasAccess = this.checkWellAccess(well, user);
      if (!hasAccess && user.role === USER_ROLES.MENTOR) {
        const { wellQuery } = await mentorWellAccessService.getMentorScope(user._id);
        hasAccess = !!(await Well.exists({ _id: well._id, ...wellQuery }));
      }
      if (!hasAccess) {
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }

      return well;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Update well record
   * @param {String} wellId - Well ID
   * @param {Object} updateData - Update data
   * @param {Object} user - Current user
   * @returns {Object} Updated well
   */
  async updateWell(wellId, updateData, user) {
    try {
      const well = await Well.findById(wellId);

      if (!well) {
        throw new Error(MESSAGES.ERROR.WELL_NOT_FOUND);
      }

      // Check if user can update this well
      if (user.role === USER_ROLES.STUDENT) {
        if (well.studentId.toString() !== user._id.toString()) {
          throw new Error(MESSAGES.ERROR.FORBIDDEN);
        }
        // Students can only update pending wells
        if (well.mentorApprovalStatus !== APPROVAL_STATUS.PENDING) {
          throw new Error('Cannot update well after mentor review');
        }
      } else if (user.role === USER_ROLES.MENTOR) {
        if (well.mentorId.toString() !== user._id.toString()) {
          throw new Error(MESSAGES.ERROR.FORBIDDEN);
        }
      } else if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role)) {
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }

      // Update location if coordinates changed
      const nextLat = Number(updateData.latitude);
      const nextLng = Number(updateData.longitude);
      if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
        updateData.latitude = nextLat;
        updateData.longitude = nextLng;
        updateData.geoLocation = {
          type: 'Point',
          coordinates: [nextLng, nextLat]
        };
      } else if (Array.isArray(updateData?.geoLocation?.coordinates) && updateData.geoLocation.coordinates.length === 2) {
        const [geoLng, geoLat] = updateData.geoLocation.coordinates.map(Number);
        if (Number.isFinite(geoLat) && Number.isFinite(geoLng)) {
          updateData.latitude = geoLat;
          updateData.longitude = geoLng;
        }
      }

      const updatedWell = await Well.findByIdAndUpdate(
        wellId,
        updateData,
        { new: true, runValidators: true }
      ).populate('studentId', 'name email institutionId')
       .populate('mentorId', 'name email');

      return updatedWell;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Get wells with geospatial queries
   * @param {Object} geoQuery - Geospatial query parameters
   * @param {Object} options - Additional options
   * @returns {Array} Wells within specified area
   */
  async getWellsInArea(geoQuery, options = {}) {
    try {
      const { longitude, latitude, radius = 1000, limit = 100 } = geoQuery;

      const wells = await Well.find({
        geoLocation: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [longitude, latitude]
            },
            $maxDistance: radius
          }
        }
      })
      .populate('studentId', 'name institutionId')
      .populate('mentorId', 'name')
      .limit(limit);

      return wells;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Search wells with text and filters
   * @param {Object} searchParams - Search parameters
   * @param {Object} options - Pagination options
   * @returns {Object} Search results with pagination
   */
  async searchWells(searchParams, options = {}) {
    try {
      const {
        text,
        state,
        district,
        wellType,
        operationalStatus,
        mentorApprovalStatus
      } = searchParams;

      const {
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = options;

      let query = {};

      // Text search
      if (text) {
        query.$text = { $search: text };
      }

      // Filter by location
      if (state) query.state = new RegExp(state, 'i');
      if (district) query.district = new RegExp(district, 'i');

      // Filter by well characteristics
      if (wellType) query.wellType = wellType;
      if (operationalStatus) query.operationalStatus = operationalStatus;
      if (mentorApprovalStatus) query.mentorApprovalStatus = mentorApprovalStatus;

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };


      const queryStart = Date.now();
      const wells = await Well.find(query)
        .populate('studentId', 'name email institutionId')
        .populate('mentorId', 'name email')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .maxTimeMS(5000);
      const total = await Well.countDocuments(query).maxTimeMS(5000);
      const queryDuration = Date.now() - queryStart;
      if (queryDuration > 2000) {
        console.warn(`[PERF] searchWells slow query: ${queryDuration}ms`, {query, options});
      }

      return {
        wells,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Check if user has access to well
   * @param {Object} well - Well record
   * @param {Object} user - Current user
   * @returns {Boolean} Has access
   */
  checkWellAccess(well, user) {
    switch (user.role) {
      case USER_ROLES.STUDENT:
        return String(well.studentId?._id || well.studentId) === String(user._id);
      
      case USER_ROLES.MENTOR: {
        const mentorId = String(user._id);
        const wellMentorId = well.mentorId ? String(well.mentorId._id || well.mentorId) : '';
        const studentMentorId = well.studentId?.mentorId ? String(well.studentId.mentorId) : '';
        return wellMentorId === mentorId || studentMentorId === mentorId;
      }
      
      case USER_ROLES.ADMIN:
      case USER_ROLES.SUPERADMIN:
        return true;
      
      default:
        return false;
    }
  }

  /**
   * Get well statistics
   * @param {Object} filters - Optional filters
   * @returns {Object} Statistics
   */
  async getWellStatistics(filters = {}) {
    try {
      const matchStage = { ...filters };

      const stats = await Well.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalWells: { $sum: 1 },
            approvedWells: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.APPROVED] }, 1, 0]
              }
            },
            pendingWells: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.PENDING] }, 1, 0]
              }
            },
            rejectedWells: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.REJECTED] }, 1, 0]
              }
            },
            functionalWells: {
              $sum: {
                $cond: [{ $eq: ['$operationalStatus', 'functional'] }, 1, 0]
              }
            },
            avgDepth: { $avg: '$depth' },
            avgWaterLevel: { $avg: '$waterLevel' }
          }
        }
      ]);

      return stats[0] || {
        totalWells: 0,
        approvedWells: 0,
        pendingWells: 0,
        rejectedWells: 0,
        functionalWells: 0,
        avgDepth: 0,
        avgWaterLevel: 0
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Trigger AI analysis for a well
   * @param {String} wellId - Well ID
   * @param {Array} imageUrls - Array of image URLs
   * @param {Object} wellMetadata - Well metadata
   * @returns {Promise} AI analysis promise
   */
  async triggerAIAnalysis(wellId, imageUrls, wellMetadata) {
    try {
      console.log(`🤖 Triggering AI analysis for well ${wellId}`);

      // Prepare AI analysis request
      const analysisRequest = {
        wellId,
        imageUrls,
        metadata: {
          location: {
            latitude: wellMetadata.latitude,
            longitude: wellMetadata.longitude
          },
          wellType: wellMetadata.wellType,
          depth: wellMetadata.depth,
          waterLevel: wellMetadata.waterLevel,
          operationalStatus: wellMetadata.operationalStatus,
          address: wellMetadata.address,
          district: wellMetadata.district,
          pincode: wellMetadata.pincode
        }
      };

      // Call AI analysis service
      const aiResults = await aiAnalysisService.analyzeWell(analysisRequest);

      // Update well with AI analysis results
      await Well.findByIdAndUpdate(wellId, {
        aiAnalysis: {
          wellTypePrediction: aiResults.wellTypePrediction,
          conditionPrediction: aiResults.conditionPrediction,
          duplicationScore: aiResults.duplicationScore,
          confidence: aiResults.confidence,
          analysisDate: aiResults.analysisDate,
          modelVersion: aiResults.modelVersion,
          processingTime: aiResults.processingTime,
          similarWells: aiResults.similarWells,
          recommendations: aiResults.recommendations,
          factors: aiResults.factors
        }
      });

      // Re-run duplicate detection with AI enhancement
      await this.enhanceDuplicateDetectionWithAI(wellId, wellMetadata, aiResults);

      console.log(`✅ AI analysis completed and stored for well ${wellId}`);
      return aiResults;

    } catch (error) {
      console.error(`❌ AI analysis failed for well ${wellId}:`, error);
      
      // Store error information in well record
      await Well.findByIdAndUpdate(wellId, {
        'aiAnalysis.error': error.message,
        'aiAnalysis.analysisDate': new Date(),
        'aiAnalysis.status': 'failed'
      }).catch(updateError => {
        console.error('Failed to update well with AI error:', updateError);
      });

      throw error;
    }
  }

  /**
   * Enhance duplicate detection with AI results
   * @param {String} wellId - Well ID
   * @param {Object} wellMetadata - Well metadata
   * @param {Object} aiResults - AI analysis results
   * @returns {Promise} Enhanced duplicate analysis
   */
  async enhanceDuplicateDetectionWithAI(wellId, wellMetadata, aiResults) {
    try {
      const duplicateDetectionService = require('./duplicateDetectionService');

      // Run enhanced duplicate detection with AI results
      const enhancedDuplicateAnalysis = await duplicateDetectionService.findAllDuplicates(
        wellMetadata,
        wellId,
        aiResults
      );

      // Update well record with enhanced duplicate analysis
      const updateData = {
        'duplicateAnalysis.aiEnhanced': true,
        'duplicateAnalysis.totalFound': enhancedDuplicateAnalysis.totalFound,
        'duplicateAnalysis.highConfidence': enhancedDuplicateAnalysis.highConfidence.length,
        'duplicateAnalysis.recommendation': enhancedDuplicateAnalysis.recommendation,
        'duplicateAnalysis.lastUpdated': new Date()
      };

      // Update duplicate flags if high confidence duplicates found
      if (enhancedDuplicateAnalysis.highConfidence.length > 0) {
        updateData.isDuplicate = true;
        updateData.duplicateOf = enhancedDuplicateAnalysis.highConfidence[0]._id;
        updateData.duplicateConfidence = enhancedDuplicateAnalysis.highConfidence[0].confidenceScore;
      } else if (enhancedDuplicateAnalysis.mediumConfidence.length > 0) {
        updateData.potentialDuplicate = true;
        updateData.duplicateConfidence = enhancedDuplicateAnalysis.mediumConfidence[0].confidenceScore;
      }

      await Well.findByIdAndUpdate(wellId, updateData);

      console.log(`🔍 Enhanced duplicate detection completed for well ${wellId}: ${enhancedDuplicateAnalysis.totalFound} potential duplicates found`);
      
      return enhancedDuplicateAnalysis;

    } catch (error) {
      console.error(`❌ Enhanced duplicate detection failed for well ${wellId}:`, error);
      throw error;
    }
  }

  /**
   * Get AI analysis results for a well
   * @param {String} wellId - Well ID
   * @param {Object} user - Current user
   * @returns {Object} AI analysis results
   */
  async getWellAIAnalysis(wellId, user) {
    try {
      const well = await Well.findById(wellId)
        .select('aiAnalysis studentId mentorId')
        .populate('studentId', 'mentorId');

      if (!well) {
        throw new Error(MESSAGES.ERROR.WELL_NOT_FOUND);
      }

      // Check access permissions
      const hasAccess = this.checkWellAccess(well, user);
      if (!hasAccess) {
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }

      return well.aiAnalysis || null;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Retry AI analysis for a well
   * @param {String} wellId - Well ID
   * @param {Object} user - Current user
   * @returns {Object} AI analysis results
   */
  async retryAIAnalysis(wellId, user) {
    try {
      const well = await Well.findById(wellId);

      if (!well) {
        throw new Error(MESSAGES.ERROR.WELL_NOT_FOUND);
      }

      // Only admins and mentors can retry AI analysis
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN, USER_ROLES.MENTOR].includes(user.role)) {
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }

      // Check if mentor has access to this well
      if (user.role === USER_ROLES.MENTOR && well.mentorId.toString() !== user._id.toString()) {
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }

      // Prepare well metadata for AI analysis
      const wellMetadata = {
        latitude: well.geoLocation.coordinates[1],
        longitude: well.geoLocation.coordinates[0],
        wellType: well.wellType,
        depth: well.depth,
        waterLevel: well.waterLevel,
        operationalStatus: well.operationalStatus,
        address: well.address,
        district: well.district,
        pincode: well.pincode
      };

      // Trigger AI analysis
      const aiResults = await this.triggerAIAnalysis(wellId, well.images, wellMetadata);

      return aiResults;

    } catch (error) {
      throw error;
    }
  }
}

module.exports = new WellService();
