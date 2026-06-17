const Well = require('../models/Well');
const User = require('../models/User');
const honorariumService = require('./honorariumService');
const notificationService = require('./notificationService');
const mentorWellAccessService = require('./mentorWellAccessService');
const { cache } = require('../utils/cache');
const { APPROVAL_STATUS, USER_ROLES, MESSAGES, BUSINESS_RULES } = require('../utils/constants');

class ApprovalWorkflowService {
  async mentorCanReviewWell(well, mentorId) {
    const id = String(mentorId);
    const wellMentorId = well.mentorId ? String(well.mentorId._id || well.mentorId) : '';
    const studentMentorId = well.studentId?.mentorId ? String(well.studentId.mentorId) : '';
    if (wellMentorId === id || studentMentorId === id) {
      return true;
    }
    const { wellQuery } = await mentorWellAccessService.getMentorScope(mentorId);
    return !!(await Well.exists({ _id: well._id, ...wellQuery }));
  }

  /**
   * Approve a well submission
   * @param {String} wellId - Well ID
   * @param {String} approverId - Approver ID (mentor/admin/superadmin)
   * @param {String} remarks - Optional approval remarks
   * @param {String} approverRole - Role of the approver (optional, will be fetched if not provided)
   * @returns {Object} Approval result
   */
  async approveWell(wellId, approverId, remarks = '', approverRole = null) {
    try {
      console.log('🔍 approvalWorkflowService.approveWell - Well ID:', wellId);
      console.log('🔍 approvalWorkflowService.approveWell - Approver ID:', approverId);
      
      // Get approver's role if not provided
      if (!approverRole) {
        const approver = await User.findById(approverId).select('role');
        if (!approver) {
          throw new Error('Approver not found');
        }
        approverRole = approver.role;
      }
      console.log('🔍 approvalWorkflowService.approveWell - Approver Role:', approverRole);
      
      // Get well and validate access
      const well = await Well.findById(wellId)
        .populate('studentId', 'name email institutionId mentorId')
        .populate('mentorId', 'name email');

      if (!well) {
        throw new Error(MESSAGES.ERROR.WELL_NOT_FOUND);
      }
      
      console.log('🔍 approvalWorkflowService.approveWell - Well found');
      const currentWellMentorId = well.mentorId ? well.mentorId._id.toString() : 'not assigned';
      console.log('🔍 approvalWorkflowService.approveWell - Well.mentorId:', currentWellMentorId);
      console.log('🔍 approvalWorkflowService.approveWell - Comparing:', currentWellMentorId, '===', approverId.toString());

      // Verify access: Mentors can only approve their assigned wells, Admins/Superadmins can approve any well
      const isAdmin = [USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(approverRole);
      const isMentor = approverRole === USER_ROLES.MENTOR;
      
      if (isMentor && !(await this.mentorCanReviewWell(well, approverId))) {
        console.error('❌ Mentor ID mismatch!');
        console.error('❌ Well mentorId:', currentWellMentorId);
        console.error('❌ Student mentorId:', well.studentId?.mentorId ? well.studentId.mentorId.toString() : 'not assigned');
        console.error('❌ Current mentorId:', approverId.toString());
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }
      
      if (isAdmin) {
        console.log('✅ Admin/Superadmin - Access granted to approve any well');
      } else {
        console.log('✅ Mentor ID matches!');
      }

      // Check if well is in pending status
      if (well.mentorApprovalStatus !== APPROVAL_STATUS.PENDING) {
        throw new Error(`Well is already ${well.mentorApprovalStatus}. Cannot approve.`);
      }

      // Validate well has required data for approval
      const validationResult = this.validateWellForApproval(well);
      if (!validationResult.valid) {
        throw new Error(`Cannot approve well: ${validationResult.errors.join(', ')}`);
      }

      // Update well status
      const approvalDate = new Date();
      const updatedWell = await Well.findByIdAndUpdate(
        wellId,
        {
          mentorApprovalStatus: APPROVAL_STATUS.APPROVED,
          ...(isMentor ? { mentorId: approverId } : {}),
          mentorRemarks: remarks,
          approvalDate,
          approvedBy: approverId
        },
        { new: true, runValidators: true }
      ).populate('studentId', 'name email institutionId')
       .populate('mentorId', 'name email');

      // Create honorarium records after approval. Honorarium is a financial
      // side-effect; it must not turn a completed approval into a client error.
      let honorariumResult = null;
      let honorariumError = null;
      try {
        honorariumResult = await honorariumService.createStudentHonorarium(wellId, well.studentId._id, approverId);
      } catch (error) {
        honorariumError = {
          stage: 'student',
          message: error.message,
        };
        console.error('Student honorarium creation failed after approval:', error.message);
      }

      // Check if mentor is eligible for batch honorarium (only for mentors, not admins)
      let mentorBatchResult = null;
      if (isMentor) {
        try {
          mentorBatchResult = await honorariumService.checkAndCreateMentorBatch(approverId);
        } catch (error) {
          honorariumError = {
            stage: 'mentorBatch',
            message: error.message,
          };
          console.error('Mentor honorarium batch creation failed after approval:', error.message);
        }
      }

      // Log approval action
      console.log(`✅ Well ${wellId} approved by ${approverRole} ${approverId}`);

      // Send notifications
      await notificationService.notifyWellApproval(
        wellId,
        well.studentId._id,
        approverId
      );

      // Invalidate dashboard caches so earnings reflect immediately
      try {
        cache.invalidateDashboard(well.studentId._id.toString(), USER_ROLES.STUDENT);
        if (isMentor) {
          cache.invalidateDashboard(approverId.toString(), USER_ROLES.MENTOR);
        }
      } catch (_) {}

      return {
        success: true,
        well: updatedWell,
        message: 'Well approved successfully',
        honorarium: honorariumResult,
        mentorBatch: mentorBatchResult,
        honorariumWarning: honorariumError,
        approvalDate
      };

    } catch (error) {
      console.error('Well approval error:', error);
      throw error;
    }
  }

  /**
   * Reject a well submission
   * @param {String} wellId - Well ID
   * @param {String} rejecterId - Rejecter ID (mentor/admin/superadmin)
   * @param {String} remarks - Mandatory rejection remarks
   * @param {String} rejecterRole - Role of the rejecter (optional, will be fetched if not provided)
   * @returns {Object} Rejection result
   */
  async rejectWell(wellId, rejecterId, remarks, rejecterRole = null) {
    try {
      if (!remarks || remarks.trim().length < 10) {
        throw new Error('Rejection remarks are required and must be at least 10 characters');
      }

      // Get rejecter's role if not provided
      if (!rejecterRole) {
        const rejecter = await User.findById(rejecterId).select('role');
        if (!rejecter) {
          throw new Error('Rejecter not found');
        }
        rejecterRole = rejecter.role;
      }
      console.log('🔍 approvalWorkflowService.rejectWell - Rejecter Role:', rejecterRole);

      // Get well and validate access
      const well = await Well.findById(wellId)
        .populate('studentId', 'name email institutionId mentorId')
        .populate('mentorId', 'name email');

      if (!well) {
        throw new Error(MESSAGES.ERROR.WELL_NOT_FOUND);
      }

      // Verify access: Mentors can only reject their assigned wells, Admins/Superadmins can reject any well
      const isAdmin = [USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(rejecterRole);
      const isMentor = rejecterRole === USER_ROLES.MENTOR;
      
      if (isMentor && !(await this.mentorCanReviewWell(well, rejecterId))) {
        throw new Error(MESSAGES.ERROR.FORBIDDEN);
      }
      
      if (isAdmin) {
        console.log('✅ Admin/Superadmin - Access granted to reject any well');
      }

      // Check if well is in pending status
      if (well.mentorApprovalStatus !== APPROVAL_STATUS.PENDING) {
        throw new Error(`Well is already ${well.mentorApprovalStatus}. Cannot reject.`);
      }

      // Update well status
      const rejectionDate = new Date();
      const updatedWell = await Well.findByIdAndUpdate(
        wellId,
        {
          mentorApprovalStatus: APPROVAL_STATUS.REJECTED,
          ...(isMentor ? { mentorId: rejecterId } : {}),
          mentorRemarks: remarks,
          rejectionDate,
          rejectedBy: rejecterId
        },
        { new: true, runValidators: true }
      ).populate('studentId', 'name email institutionId')
       .populate('mentorId', 'name email');

      // Log rejection action
      console.log(`❌ Well ${wellId} rejected by ${rejecterRole} ${rejecterId}: ${remarks}`);

      // Send rejection notification to student
      await notificationService.notifyWellRejection(
        wellId,
        well.studentId._id,
        rejecterId,
        remarks
      );

      // Invalidate dashboard caches so status reflects immediately
      try {
        cache.invalidateDashboard(well.studentId._id.toString(), USER_ROLES.STUDENT);
        if (isMentor) {
          cache.invalidateDashboard(rejecterId.toString(), USER_ROLES.MENTOR);
        }
      } catch (_) {}

      return {
        success: true,
        well: updatedWell,
        message: 'Well rejected successfully',
        rejectionDate
      };

    } catch (error) {
      console.error('Well rejection error:', error);
      throw error;
    }
  }

  /**
   * Validate well data for approval
   * @param {Object} well - Well document
   * @returns {Object} Validation result
   */
  validateWellForApproval(well) {
    const errors = [];

    // Check required images (1-4 images acceptable)
    if (!well.images || well.images.length < 1 || well.images.length > BUSINESS_RULES.REQUIRED_IMAGES_COUNT) {
      errors.push(`Between 1 and ${BUSINESS_RULES.REQUIRED_IMAGES_COUNT} images are required`);
    }

    // Check GPS coordinates
    if (!well.geoLocation || !well.geoLocation.coordinates) {
      errors.push('GPS coordinates are required');
    }

    // Check mandatory fields
    const requiredFields = ['address', 'state', 'district', 'pincode', 'operationalStatus', 'depth', 'waterLevel', 'wellType'];
    requiredFields.forEach(field => {
      if (!well[field]) {
        errors.push(`${field} is required`);
      }
    });

    // Check water level vs depth
    if (well.waterLevel > well.depth) {
      errors.push('Water level cannot be greater than well depth');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Get approval workflow statistics for mentor
   * @param {String} mentorId - Mentor ID
   * @returns {Object} Workflow statistics
   */
  async getMentorWorkflowStats(mentorId) {
    try {
      const stats = await Well.aggregate([
        { $match: { mentorId: mentorId } },
        {
          $group: {
            _id: '$mentorApprovalStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      const result = {
        pending: 0,
        approved: 0,
        rejected: 0,
        total: 0
      };

      stats.forEach(stat => {
        result[stat._id] = stat.count;
        result.total += stat.count;
      });

      // Get honorarium information using honorarium service
      const honorariumSummary = await honorariumService.getHonorariumSummary(mentorId, USER_ROLES.MENTOR);
      result.honorarium = {
        totalEarned: honorariumSummary.totalAmount,
        batchCount: honorariumSummary.batchCount || 0,
        averagePerBatch: honorariumSummary.averagePerBatch || 0
      };

      return result;

    } catch (error) {
      console.error('Mentor workflow stats error:', error);
      throw error;
    }
  }

  /**
   * Get pending wells for mentor review
   * @param {String} mentorId - Mentor ID
   * @param {Object} options - Query options
   * @returns {Object} Pending wells with pagination
   */
  async getPendingWellsForMentor(mentorId, options = {}) {
    try {
      const {
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'asc' // Oldest first for review queue
      } = options;

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

      const wells = await Well.find({
        mentorId,
        mentorApprovalStatus: APPROVAL_STATUS.PENDING
      })
      .populate('studentId', 'name email institutionId')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit));

      const total = await Well.countDocuments({
        mentorId,
        mentorApprovalStatus: APPROVAL_STATUS.PENDING
      });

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
      console.error('Get pending wells error:', error);
      throw error;
    }
  }

  /**
   * Bulk approve wells (for admin use)
   * @param {Array} wellIds - Array of well IDs
   * @param {String} adminId - Admin ID
   * @param {String} remarks - Bulk approval remarks
   * @returns {Object} Bulk approval result
   */
  async bulkApproveWells(wellIds, adminId, remarks = 'Bulk approved by admin') {
    try {
      const results = {
        successful: [],
        failed: [],
        totalProcessed: wellIds.length
      };

      for (const wellId of wellIds) {
        try {
          const well = await Well.findById(wellId);
          if (!well) {
            results.failed.push({ wellId, error: 'Well not found' });
            continue;
          }

          if (well.mentorApprovalStatus !== APPROVAL_STATUS.PENDING) {
            results.failed.push({ wellId, error: 'Well not in pending status' });
            continue;
          }

          // Approve the well using mentor ID from the well
          const approvalResult = await this.approveWell(wellId, well.mentorId.toString(), remarks);
          results.successful.push({ wellId, result: approvalResult });

        } catch (error) {
          results.failed.push({ wellId, error: error.message });
        }
      }

      console.log(`📋 Bulk approval completed: ${results.successful.length} successful, ${results.failed.length} failed`);
      return results;

    } catch (error) {
      console.error('Bulk approve wells error:', error);
      throw error;
    }
  }
}

module.exports = new ApprovalWorkflowService();
