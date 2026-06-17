const User = require('../models/User');
const Well = require('../models/Well');
const duplicateDetectionService = require('./duplicateDetectionService');
const { APPROVAL_STATUS, BUSINESS_RULES, USER_ROLES, MESSAGES } = require('../utils/constants');

class BusinessRulesService {
  /**
   * Validate student well submission rules
   * @param {String} studentId - Student ID
   * @returns {Object} Validation result
   */
  async validateStudentWellSubmission(studentId) {
    try {
      console.log('🚀 [VALIDATION] Starting validation for student:', studentId);
      
      const student = await User.findById(studentId);
      
      if (!student) {
        console.log('❌ [VALIDATION] Student not found');
        throw new Error('Student not found');
      }

      console.log('✅ [VALIDATION] Student found:', student.name, student.email);

      if (student.role !== USER_ROLES.STUDENT) {
        console.log('❌ [VALIDATION] Not a student, role:', student.role);
        throw new Error('Only students can submit wells');
      }

      if (!student.isActive) {
        console.log('❌ [VALIDATION] Student account inactive');
        throw new Error('Student account is inactive');
      }

      // ✅ REAL-TIME COUNT: Check actual well count from database, not cached User.wellsSubmitted
      console.log('🔍 [VALIDATION] Checking actual well count from database...');
      const actualWellCount = await Well.countDocuments({
        studentId,
        mentorApprovalStatus: {
          $in: [APPROVAL_STATUS.PENDING, APPROVAL_STATUS.APPROVED],
        },
      });
      
      console.log('📊 [VALIDATION] Student:', student.email);
      console.log('📊 [VALIDATION] User.wellsSubmitted (cached):', student.wellsSubmitted);
      console.log('📊 [VALIDATION] Actual DB count:', actualWellCount);
      console.log('📊 [VALIDATION] Max allowed:', BUSINESS_RULES.MAX_WELLS_PER_STUDENT);

      // Check well submission limit using REAL count from database
      if (actualWellCount >= BUSINESS_RULES.MAX_WELLS_PER_STUDENT) {
        console.log('❌ [VALIDATION] LIMIT REACHED! Actual count:', actualWellCount, 'Max:', BUSINESS_RULES.MAX_WELLS_PER_STUDENT);
        throw new Error(MESSAGES.ERROR.MAX_WELLS_EXCEEDED);
      }

      console.log('✅ [VALIDATION] Validation passed! Remaining wells:', BUSINESS_RULES.MAX_WELLS_PER_STUDENT - actualWellCount);

      return {
        valid: true,
        remainingWells: BUSINESS_RULES.MAX_WELLS_PER_STUDENT - actualWellCount,
        message: 'Student can submit wells'
      };

    } catch (error) {
      console.log('❌ [VALIDATION] Error:', error.message);
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * Validate mentor student assignment rules
   * @param {String} mentorId - Mentor ID
   * @returns {Object} Validation result
   */
  async validateMentorAssignment(mentorId) {
    try {
      const mentor = await User.findById(mentorId);
      
      if (!mentor) {
        throw new Error('Mentor not found');
      }

      if (mentor.role !== USER_ROLES.MENTOR) {
        throw new Error('Only mentors can be assigned students');
      }

      if (!mentor.isActive) {
        throw new Error('Mentor account is inactive');
      }

      const assignedStudentsCount = mentor.assignedStudents ? mentor.assignedStudents.length : 0;

      // Check student assignment limit
      if (assignedStudentsCount >= BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        throw new Error(MESSAGES.ERROR.MAX_STUDENTS_EXCEEDED);
      }

      return {
        valid: true,
        remainingCapacity: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - assignedStudentsCount,
        message: 'Mentor can accept more students'
      };

    } catch (error) {
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * Validate well data completeness and business rules
   * @param {Object} wellData - Well submission data
   * @returns {Object} Validation result
   */
  async validateWellData(wellData) {
    try {
      const errors = [];

      // Validate required images count (1-3 images)
      if (!wellData.images || wellData.images.length < 1 || wellData.images.length > BUSINESS_RULES.REQUIRED_IMAGES_COUNT) {
        errors.push(`Between 1 and ${BUSINESS_RULES.REQUIRED_IMAGES_COUNT} images are required`);
      }

      // Validate water level vs depth
      if (wellData.waterLevel > wellData.depth) {
        errors.push('Water level cannot be greater than well depth');
      }

      // Validate coordinates are within India
      const { isValidCoordinates } = require('../utils/validation');
      if (!isValidCoordinates(wellData.latitude, wellData.longitude)) {
        errors.push(MESSAGES.ERROR.INVALID_COORDINATES);
      }

      // Validate maintenance date
      if (new Date(wellData.lastMaintenance) > new Date()) {
        errors.push('Last maintenance date cannot be in the future');
      }

      // Validate risk indicators count
      if (wellData.riskIndicators && wellData.riskIndicators.length > 4) {
        errors.push('Maximum 4 risk indicators allowed');
      }

      if (errors.length > 0) {
        return {
          valid: false,
          errors
        };
      }

      return {
        valid: true,
        message: 'Well data is valid'
      };

    } catch (error) {
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * Check for duplicate wells within radius
   * @param {Number} latitude - Well latitude
   * @param {Number} longitude - Well longitude
   * @param {String} excludeWellId - Well ID to exclude from check
   * @returns {Object} Duplicate check result
   */
  async checkDuplicateWells(latitude, longitude, excludeWellId = null) {
    try {
      const duplicateAnalysis = await duplicateDetectionService.findAllDuplicates({
        latitude,
        longitude,
        address: '', // Will be provided in full validation
        district: '',
        pincode: ''
      }, excludeWellId);

      if (duplicateAnalysis.highConfidence.length > 0) {
        return {
          isDuplicate: true,
          confidence: 'high',
          duplicateCount: duplicateAnalysis.totalFound,
          nearbyWells: duplicateAnalysis.highConfidence.map(well => ({
            id: well._id,
            distance: well.distance,
            address: well.address,
            studentName: well.studentId?.name,
            submissionDate: well.createdAt,
            confidenceScore: well.confidenceScore
          })),
          recommendation: duplicateAnalysis.recommendation,
          message: `${duplicateAnalysis.highConfidence.length} high-confidence duplicate(s) found`
        };
      }

      if (duplicateAnalysis.mediumConfidence.length > 0) {
        return {
          isDuplicate: true,
          confidence: 'medium',
          duplicateCount: duplicateAnalysis.totalFound,
          nearbyWells: duplicateAnalysis.mediumConfidence.map(well => ({
            id: well._id,
            distance: well.distance,
            address: well.address,
            studentName: well.studentId?.name,
            submissionDate: well.createdAt,
            confidenceScore: well.confidenceScore
          })),
          recommendation: duplicateAnalysis.recommendation,
          message: `${duplicateAnalysis.mediumConfidence.length} potential duplicate(s) found`
        };
      }

      return {
        isDuplicate: false,
        confidence: 'low',
        duplicateCount: duplicateAnalysis.totalFound,
        recommendation: duplicateAnalysis.recommendation,
        message: 'No high-confidence duplicates found'
      };

    } catch (error) {
      return {
        isDuplicate: false,
        error: error.message
      };
    }
  }

  /**
   * Validate honorarium eligibility
   * @param {String} wellId - Well ID
   * @returns {Object} Eligibility result
   */
  async validateHonorariumEligibility(wellId) {
    try {
      const well = await Well.findById(wellId).populate('studentId mentorId');

      if (!well) {
        throw new Error('Well not found');
      }

      if (!well.isEligibleForHonorarium()) {
        return {
          eligible: false,
          reason: 'Well must be approved by mentor to be eligible for honorarium'
        };
      }

      // Check if honorarium already exists
      const Honorarium = require('../models/Honorarium');
      const existingHonorarium = await Honorarium.findOne({ wellId });

      if (existingHonorarium) {
        return {
          eligible: false,
          reason: 'Honorarium already processed for this well'
        };
      }

      return {
        eligible: true,
        studentAmount: BUSINESS_RULES.STUDENT_HONORARIUM,
        message: 'Well is eligible for student honorarium'
      };

    } catch (error) {
      return {
        eligible: false,
        error: error.message
      };
    }
  }

  /**
   * Validate mentor honorarium batch eligibility
   * @param {String} mentorId - Mentor ID
   * @returns {Object} Batch eligibility result
   */
  async validateMentorHonorariumBatch(mentorId) {
    try {
      const mentor = await User.findById(mentorId);

      if (!mentor || mentor.role !== USER_ROLES.MENTOR) {
        throw new Error('Invalid mentor');
      }

      const assignedStudentIds = await User.distinct('_id', {
        role: USER_ROLES.STUDENT,
        isActive: true,
        mentorId,
      });

      if (assignedStudentIds.length < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        return {
          eligible: false,
          currentCount: assignedStudentIds.length,
          requiredCount: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
          reason: `Need ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - assignedStudentIds.length} more assigned students for mentor honorarium batch`,
        };
      }

      const approvedWells = await Well.find({
        mentorId,
        studentId: { $in: assignedStudentIds },
        mentorApprovalStatus: 'approved',
      }).populate('studentId', 'name');

      const studentsWithVerifiedWells = new Set(
        approvedWells.map((well) => String(well.studentId?._id || well.studentId))
      );

      if (studentsWithVerifiedWells.size < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        return {
          eligible: false,
          currentCount: studentsWithVerifiedWells.size,
          requiredCount: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
          reason: `Need ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - studentsWithVerifiedWells.size} more students with verified wells for mentor honorarium batch`,
        };
      }

      const batchWellCandidates = [];
      const wellsByStudent = new Map();
      approvedWells.forEach((well) => {
        const studentId = String(well.studentId?._id || well.studentId);
        if (!wellsByStudent.has(studentId)) wellsByStudent.set(studentId, []);
        wellsByStudent.get(studentId).push(well);
      });

      for (const studentId of assignedStudentIds) {
        const studentWells = wellsByStudent.get(String(studentId)) || [];
        if (studentWells[0]) batchWellCandidates.push(studentWells[0]);
      }

      const batchWells = batchWellCandidates.slice(0, BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR);
      const wellIds = batchWells.map((well) => well._id);

      const Honorarium = require('../models/Honorarium');
      const existingBatch = await Honorarium.findOne({
        userId: mentorId,
        userRole: USER_ROLES.MENTOR,
        'batchStudents.wellId': { $in: wellIds },
      });

      if (existingBatch) {
        return {
          eligible: false,
          reason: 'Honorarium batch already processed for these wells',
        };
      }

      return {
        eligible: true,
        batchWells: batchWells.map((well) => ({
          wellId: well._id,
          studentId: well.studentId._id,
          studentName: well.studentId.name,
          approvalDate: well.approvalDate
        })),
        mentorAmount: BUSINESS_RULES.MENTOR_HONORARIUM,
        message: 'Mentor is eligible for honorarium batch'
      };

    } catch (error) {
      return {
        eligible: false,
        error: error.message
      };
    }
  }

  /**
   * Validate institution capacity and limits
   * @param {String} institutionId - Institution ID
   * @returns {Object} Institution capacity result
   */
  async validateInstitutionCapacity(institutionId) {
    try {
      const students = await User.find({ 
        institutionId, 
        role: USER_ROLES.STUDENT, 
        isActive: true 
      });

      const mentors = await User.find({ 
        institutionId, 
        role: USER_ROLES.MENTOR, 
        isActive: true 
      });

      const totalWells = await Well.countDocuments({
        studentId: { $in: students.map(s => s._id) }
      });

      const approvedWells = await Well.countDocuments({
        studentId: { $in: students.map(s => s._id) },
        mentorApprovalStatus: 'approved'
      });

      // Calculate mentor capacity
      const totalMentorCapacity = mentors.length * BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR;
      const assignedStudents = mentors.reduce((total, mentor) => {
        return total + (mentor.assignedStudents ? mentor.assignedStudents.length : 0);
      }, 0);

      return {
        institutionId,
        students: {
          total: students.length,
          active: students.filter(s => s.isActive).length
        },
        mentors: {
          total: mentors.length,
          active: mentors.filter(m => m.isActive).length,
          capacity: totalMentorCapacity,
          assigned: assignedStudents,
          available: totalMentorCapacity - assignedStudents
        },
        wells: {
          total: totalWells,
          approved: approvedWells,
          pending: totalWells - approvedWells
        },
        canAcceptMoreStudents: assignedStudents < totalMentorCapacity
      };

    } catch (error) {
      return {
        error: error.message
      };
    }
  }

  /**
   * Validate overall program progress
   * @returns {Object} Program progress validation
   */
  async validateProgramProgress() {
    try {
      const totalWells = await Well.countDocuments();
      const approvedWells = await Well.countDocuments({ mentorApprovalStatus: 'approved' });
      const pendingWells = await Well.countDocuments({ mentorApprovalStatus: 'pending' });
      const rejectedWells = await Well.countDocuments({ mentorApprovalStatus: 'rejected' });

      const progressPercentage = (approvedWells / BUSINESS_RULES.TARGET_WELLS) * 100;

      return {
        target: BUSINESS_RULES.TARGET_WELLS,
        progress: {
          total: totalWells,
          approved: approvedWells,
          pending: pendingWells,
          rejected: rejectedWells,
          percentage: Math.round(progressPercentage * 100) / 100
        },
        remaining: BUSINESS_RULES.TARGET_WELLS - approvedWells,
        onTrack: approvedWells >= (BUSINESS_RULES.TARGET_WELLS * 0.1), // At least 10% progress
        message: `${approvedWells} of ${BUSINESS_RULES.TARGET_WELLS} wells approved (${progressPercentage.toFixed(1)}%)`
      };

    } catch (error) {
      return {
        error: error.message
      };
    }
  }

  /**
   * Comprehensive validation for well submission
   * @param {Object} wellData - Well data
   * @param {String} studentId - Student ID
   * @returns {Object} Complete validation result
   */
  async validateCompleteWellSubmission(wellData, studentId) {
    try {
      const validations = await Promise.all([
        this.validateStudentWellSubmission(studentId),
        this.validateWellData(wellData),
        duplicateDetectionService.findAllDuplicates(wellData)
      ]);

      const [studentValidation, wellDataValidation, duplicateAnalysis] = validations;

      const errors = [];
      const warnings = [];

      // Collect errors
      if (!studentValidation.valid) {
        errors.push(studentValidation.error);
      }

      if (!wellDataValidation.valid) {
        if (wellDataValidation.errors) {
          errors.push(...wellDataValidation.errors);
        } else {
          errors.push(wellDataValidation.error);
        }
      }

      // Collect warnings based on duplicate analysis
      if (duplicateAnalysis.highConfidence.length > 0) {
        warnings.push(`High-confidence duplicates found: ${duplicateAnalysis.recommendation.message}`);
      } else if (duplicateAnalysis.mediumConfidence.length > 0) {
        warnings.push(`Potential duplicates found: ${duplicateAnalysis.recommendation.message}`);
      }

      return {
        valid: errors.length === 0,
        errors,
        warnings,
        duplicateAnalysis,
        remainingWells: studentValidation.valid ? studentValidation.remainingWells : 0
      };

    } catch (error) {
      return {
        valid: false,
        errors: [error.message]
      };
    }
  }
}

module.exports = new BusinessRulesService();
