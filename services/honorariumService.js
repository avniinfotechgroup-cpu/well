const Honorarium = require('../models/Honorarium');
const Well = require('../models/Well');
const User = require('../models/User');
const { USER_ROLES, BUSINESS_RULES, APPROVAL_STATUS, HONORARIUM_STATUS } = require('../utils/constants');

class HonorariumService {
  /**
   * Calculate and create student honorarium
   * @param {String} wellId - Well ID
   * @param {String} studentId - Student ID
   * @param {String} approvedBy - Mentor ID who approved
   * @returns {Object} Honorarium record
   */
  async createStudentHonorarium(wellId, studentId, approvedBy) {
    try {
      // Check if honorarium already exists
      const existingHonorarium = await Honorarium.findOne({ wellId });
      if (existingHonorarium) {
        return {
          success: false,
          message: 'Honorarium already exists for this well',
          honorarium: existingHonorarium
        };
      }

      // Verify well is approved
      const well = await Well.findById(wellId);
      if (!well || well.mentorApprovalStatus !== APPROVAL_STATUS.APPROVED) {
        throw new Error('Well must be approved to create honorarium');
      }

      // Get student details for institution information
      const student = await User.findById(studentId);
      if (!student || !student.institutionId) {
        throw new Error('Student not found or missing institution information');
      }

      // Create honorarium record
      const honorarium = new Honorarium({
        userId: studentId,
        userRole: USER_ROLES.STUDENT,
        wellId,
        amount: BUSINESS_RULES.STUDENT_HONORARIUM,
        status: HONORARIUM_STATUS.PENDING,
        institutionId: student.institutionId,
        institutionName: `Institution-${student.institutionId}`,
        description: `Honorarium for approved well submission - ${well.address}`,
        transactionType: 'credit',
        metadata: {
          wellAddress: well.address,
          wellType: well.wellType,
          approvalDate: well.approvalDate
        }
      });

      const savedHonorarium = await honorarium.save();

      // Update student's total honorarium earned
      await User.findByIdAndUpdate(studentId, {
        $inc: { 
          totalHonorariumEarned: BUSINESS_RULES.STUDENT_HONORARIUM,
          approvedWellsCount: 1
        }
      });

      console.log(`💰 Student honorarium created: ₹${BUSINESS_RULES.STUDENT_HONORARIUM} for well ${wellId}`);

      return {
        success: true,
        honorarium: savedHonorarium,
        amount: BUSINESS_RULES.STUDENT_HONORARIUM
      };

    } catch (error) {
      console.error('Student honorarium creation error:', error);
      throw error;
    }
  }

  /**
   * Check and create mentor honorarium batch
   * @param {String} mentorId - Mentor ID
   * @returns {Object} Batch creation result
   */
  async checkAndCreateMentorBatch(mentorId) {
    try {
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
          message: `Need ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - assignedStudentIds.length} more supervised students for mentor batch`,
        };
      }

      const approvedWells = await Well.find({
        mentorId,
        studentId: { $in: assignedStudentIds },
        mentorApprovalStatus: APPROVAL_STATUS.APPROVED,
      }).populate('studentId', 'name email').sort({ approvalDate: 1 });

      if (approvedWells.length < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        return {
          eligible: false,
          currentCount: approvedWells.length,
          requiredCount: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
          message: `Need ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - approvedWells.length} more approved student wells for mentor batch`,
        };
      }

      const existingMentorHonoraria = await Honorarium.find({
        userId: mentorId,
        userRole: USER_ROLES.MENTOR,
      });

      const processedWellIds = new Set();
      existingMentorHonoraria.forEach(h => {
        if (h.batchDetails && h.batchDetails.wellIds) {
          h.batchDetails.wellIds.forEach(wellId => processedWellIds.add(wellId.toString()));
        }
        if (Array.isArray(h.batchStudents)) {
          h.batchStudents.forEach((student) => {
            if (student.wellId) processedWellIds.add(student.wellId.toString());
          });
        }
      });

      // Filter out wells that are already processed
      const unprocessedWells = approvedWells.filter(well => 
        !processedWellIds.has(well._id.toString())
      );

      if (unprocessedWells.length < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        return {
          eligible: false,
          currentCount: unprocessedWells.length,
          requiredCount: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
          message: `Only ${unprocessedWells.length} unprocessed approved wells available`,
        };
      }

      const batchWells = unprocessedWells.slice(0, BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR);
      const batchResult = await this.createMentorHonorariumBatch(mentorId, batchWells);

      return {
        eligible: true,
        batchCreated: true,
        ...batchResult
      };

    } catch (error) {
      console.error('Mentor batch check error:', error);
      throw error;
    }
  }

  /**
   * Create mentor honorarium batch
   * @param {String} mentorId - Mentor ID
   * @param {Array} wells - Array of approved wells
   * @returns {Object} Honorarium batch record
   */
  async createMentorHonorariumBatch(mentorId, wells) {
    try {
      // Get mentor details for institution information
      const mentor = await User.findById(mentorId);
      if (!mentor || !mentor.institutionId) {
        throw new Error('Mentor not found or missing institution information');
      }

      const batchStudents = wells.map(well => ({
        studentId: well.studentId._id,
        studentName: well.studentId.name,
        wellId: well._id,
        approvalDate: well.approvalDate,
        wellAddress: well.address
      }));

      const batchNumber = await this.getNextBatchNumber(mentorId);
      const batchId = `BATCH-${Date.now()}-${mentorId.toString().slice(-6)}-${batchNumber}`;

      const honorarium = new Honorarium({
        userId: mentorId,
        userRole: USER_ROLES.MENTOR,
        amount: BUSINESS_RULES.MENTOR_HONORARIUM,
        batchId,
        status: HONORARIUM_STATUS.PENDING,
        institutionId: mentor.institutionId,
        institutionName: mentor.institutionName || `Institution-${mentor.institutionId}`,
        description: `Mentor honorarium for batch of ${wells.length} approved wells`,
        transactionType: 'credit',
        batchDetails: {
          wellIds: wells.map(w => w._id),
          studentCount: wells.length,
          batchDate: new Date(),
          batchNumber
        },
        batchStudents
      });

      const savedHonorarium = await honorarium.save();

      // Update mentor's total honorarium earned
      await User.findByIdAndUpdate(mentorId, {
        $inc: { 
          totalHonorariumEarned: BUSINESS_RULES.MENTOR_HONORARIUM,
          honorariumBatchesCount: 1
        }
      });

      console.log(`💰 Mentor honorarium batch created: ₹${BUSINESS_RULES.MENTOR_HONORARIUM} for mentor ${mentorId}`);

      return {
        honorarium: savedHonorarium,
        batchNumber: honorarium.batchDetails.batchNumber,
        wellCount: wells.length,
        amount: BUSINESS_RULES.MENTOR_HONORARIUM
      };

    } catch (error) {
      console.error('Mentor honorarium batch creation error:', error);
      throw error;
    }
  }

  /**
   * Get next batch number for mentor
   * @param {String} mentorId - Mentor ID
   * @returns {Number} Next batch number
   */
  async getNextBatchNumber(mentorId) {
    try {
      const lastBatch = await Honorarium.findOne({
        userId: mentorId,
        userRole: USER_ROLES.MENTOR
      }).sort({ 'batchDetails.batchNumber': -1 });

      return lastBatch && lastBatch.batchDetails ? 
        (lastBatch.batchDetails.batchNumber || 0) + 1 : 1;

    } catch (error) {
      console.error('Get next batch number error:', error);
      return 1;
    }
  }

  /**
   * Get honorarium summary for user
   * @param {String} userId - User ID
   * @param {String} userRole - User role
   * @returns {Object} Honorarium summary
   */
  async getHonorariumSummary(userId, userRole) {
    try {
      const honoraria = await Honorarium.find({ userId, userRole })
        .populate('wellId', 'address wellType approvalDate')
        .sort({ createdAt: -1 });

      const summary = {
        totalAmount: 0,
        totalTransactions: honoraria.length,
        approvedAmount: 0,
        pendingAmount: 0,
        transactions: []
      };

      honoraria.forEach(h => {
        summary.totalAmount += h.amount;
        
        if (h.status === HONORARIUM_STATUS.PROCESSED || h.status === HONORARIUM_STATUS.PAID) {
          summary.approvedAmount += h.amount;
        } else if (h.status === HONORARIUM_STATUS.PENDING) {
          summary.pendingAmount += h.amount;
        }

        summary.transactions.push({
          id: h._id,
          amount: h.amount,
          status: h.status,
          description: h.description,
          createdAt: h.createdAt,
          approvedAt: h.approvedAt,
          wellId: h.wellId?._id,
          wellAddress: h.wellId?.address,
          batchNumber: h.batchDetails?.batchNumber,
          batchWellCount: h.batchDetails?.wellIds?.length
        });
      });

      // Add role-specific information
      if (userRole === USER_ROLES.MENTOR) {
        const batchCount = honoraria.filter(h => h.userRole === USER_ROLES.MENTOR).length;
        summary.batchCount = batchCount;
        summary.averagePerBatch = batchCount > 0 ? summary.totalAmount / batchCount : 0;
      }

      return summary;

    } catch (error) {
      console.error('Get honorarium summary error:', error);
      throw error;
    }
  }

  /**
   * Get honorarium report for institution
   * @param {String} institutionId - Institution ID
   * @returns {Object} Institution honorarium report
   */
  async getInstitutionHonorariumReport(institutionId) {
    try {
      // Get all users from the institution
      const users = await User.find({ institutionId });
      const userIds = users.map(u => u._id);

      // Get all honoraria for institution users
      const honoraria = await Honorarium.find({ userId: { $in: userIds } })
        .populate('userId', 'name email role')
        .populate('wellId', 'address wellType');

      const report = {
        institutionId,
        totalAmount: 0,
        studentHonoraria: {
          count: 0,
          amount: 0,
          transactions: []
        },
        mentorHonoraria: {
          count: 0,
          amount: 0,
          batchCount: 0,
          transactions: []
        },
        summary: {
          totalUsers: users.length,
          studentsCount: users.filter(u => u.role === USER_ROLES.STUDENT).length,
          mentorsCount: users.filter(u => u.role === USER_ROLES.MENTOR).length
        }
      };

      honoraria.forEach(h => {
        report.totalAmount += h.amount;

        if (h.userRole === USER_ROLES.STUDENT) {
          report.studentHonoraria.count++;
          report.studentHonoraria.amount += h.amount;
          report.studentHonoraria.transactions.push({
            userId: h.userId._id,
            userName: h.userId.name,
            amount: h.amount,
            wellAddress: h.wellId?.address,
            date: h.approvedAt
          });
        } else if (h.userRole === USER_ROLES.MENTOR) {
          report.mentorHonoraria.count++;
          report.mentorHonoraria.amount += h.amount;
          report.mentorHonoraria.batchCount++;
          report.mentorHonoraria.transactions.push({
            userId: h.userId._id,
            userName: h.userId.name,
            amount: h.amount,
            batchNumber: h.batchDetails?.batchNumber,
            wellCount: h.batchDetails?.wellIds?.length,
            date: h.approvedAt
          });
        }
      });

      return report;

    } catch (error) {
      console.error('Institution honorarium report error:', error);
      throw error;
    }
  }

  /**
   * Get system-wide honorarium statistics
   * @returns {Object} System honorarium statistics
   */
  async getSystemHonorariumStats() {
    try {
      const stats = await Honorarium.aggregate([
        {
          $group: {
            _id: '$userRole',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
            approvedAmount: {
              $sum: {
                $cond: [{ $eq: ['$status', HONORARIUM_STATUS.PROCESSED] }, '$amount', 0]
              }
            },
            pendingAmount: {
              $sum: {
                $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0]
              }
            }
          }
        }
      ]);

      const result = {
        total: {
          amount: 0,
          transactions: 0,
          approved: 0,
          pending: 0
        },
        students: {
          amount: 0,
          transactions: 0,
          approved: 0,
          pending: 0
        },
        mentors: {
          amount: 0,
          transactions: 0,
          approved: 0,
          pending: 0,
          batches: 0
        },
        recentTransactions: []
      };

      stats.forEach(stat => {
        result.total.amount += stat.totalAmount;
        result.total.transactions += stat.count;
        result.total.approved += stat.approvedAmount;
        result.total.pending += stat.pendingAmount;

        if (stat._id === USER_ROLES.STUDENT) {
          result.students.amount = stat.totalAmount;
          result.students.transactions = stat.count;
          result.students.approved = stat.approvedAmount;
          result.students.pending = stat.pendingAmount;
        } else if (stat._id === USER_ROLES.MENTOR) {
          result.mentors.amount = stat.totalAmount;
          result.mentors.transactions = stat.count;
          result.mentors.approved = stat.approvedAmount;
          result.mentors.pending = stat.pendingAmount;
          result.mentors.batches = stat.count; // Each mentor transaction is a batch
        }
      });

      const recentTransactions = await Honorarium.find({})
        .populate('userId', 'name email role')
        .populate('wellId', 'address')
        .sort({ createdAt: -1 })
        .limit(20)
        .select('amount status description createdAt userRole userId wellId batchDetails');

      result.recentTransactions = recentTransactions;

      return result;

    } catch (error) {
      console.error('System honorarium stats error:', error);
      throw error;
    }
  }

  /**
   * Reset honorarium rows that were marked processed/paid without admin payment timestamps.
   * @returns {Object}
   */
  async normalizeHonorariumPaymentStates() {
    const result = await Honorarium.updateMany(
      {
        status: { $in: [HONORARIUM_STATUS.PROCESSED, HONORARIUM_STATUS.PAID] },
        processedAt: null,
        paidAt: null,
      },
      {
        $set: { status: HONORARIUM_STATUS.PENDING },
        $unset: { paymentReference: '' },
      }
    );

    return { resetCount: result.modifiedCount || 0 };
  }

  /**
   * Create pending mentor honorarium batches when eligibility criteria is met.
   * @returns {Object}
   */
  async ensureEligibleMentorBatches() {
    const mentors = await User.find({ role: USER_ROLES.MENTOR, isActive: true })
      .select('_id')
      .lean();
    const results = { created: 0, skipped: 0, failed: 0 };

    for (const mentor of mentors) {
      try {
        const result = await this.checkAndCreateMentorBatch(String(mentor._id));
        if (result.batchCreated) {
          results.created += 1;
        } else {
          results.skipped += 1;
        }
      } catch (error) {
        results.failed += 1;
      }
    }

    return results;
  }

  /**
   * Sync missing honorarium records from approved wells / mentor batches.
   * @returns {Object}
   */
  async syncEligibleHonorariumRecords() {
    const approvedWells = await Well.find({ mentorApprovalStatus: APPROVAL_STATUS.APPROVED })
      .select('_id studentId mentorId approvalDate address wellType')
      .populate('studentId', 'institutionId institutionName role isActive')
      .sort({ approvalDate: 1 })
      .lean();

    const wellsByStudent = new Map();
    approvedWells.forEach((well) => {
      const studentId = String(well.studentId?._id || well.studentId || '');
      if (!studentId || !well.studentId?.isActive) return;
      if (!wellsByStudent.has(studentId)) wellsByStudent.set(studentId, []);
      wellsByStudent.get(studentId).push(well);
    });

    const studentResults = { created: 0, skipped: 0, failed: 0 };
    for (const [studentId, wells] of wellsByStudent.entries()) {
      const cappedWells = wells.slice(0, BUSINESS_RULES.MAX_WELLS_PER_STUDENT);
      for (const well of cappedWells) {
        const existing = await Honorarium.findOne({ wellId: well._id }).select('_id').lean();
        if (existing) {
          studentResults.skipped += 1;
          continue;
        }

        try {
          await this.createStudentHonorarium(String(well._id), studentId, well.mentorId);
          studentResults.created += 1;
        } catch (error) {
          studentResults.failed += 1;
        }
      }
    }

    const mentors = await User.find({ role: USER_ROLES.MENTOR, isActive: true })
      .select('_id assignedStudents')
      .lean();
    const mentorResults = { created: 0, skipped: 0, failed: 0 };

    for (const mentor of mentors) {
      const assignedStudentIds = await User.distinct('_id', {
        role: USER_ROLES.STUDENT,
        isActive: true,
        $or: [
          { mentorId: mentor._id },
          { _id: { $in: Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents : [] } },
        ],
      });

      if (assignedStudentIds.length < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        mentorResults.skipped += 1;
        continue;
      }

      try {
        const result = await this.checkAndCreateMentorBatch(String(mentor._id));
        if (result.batchCreated) {
          mentorResults.created += 1;
        } else {
          mentorResults.skipped += 1;
        }
      } catch (error) {
        mentorResults.failed += 1;
      }
    }

    return {
      students: studentResults,
      mentors: mentorResults,
    };
  }

  /**
   * Process pending honoraria (for batch processing)
   * @param {String} processedBy - Admin user id
   * @returns {Object} Processing result
   */
  async processPendingHonoraria(processedBy = null) {
    try {
      await this.normalizeHonorariumPaymentStates();
      await this.syncEligibleHonorariumRecords();

      const pendingHonoraria = await Honorarium.find({
        status: HONORARIUM_STATUS.PENDING,
        processedAt: null,
        paidAt: null,
      });
      
      const results = {
        processed: 0,
        failed: 0,
        totalAmount: 0,
        errors: []
      };

      for (const honorarium of pendingHonoraria) {
        try {
          await Honorarium.findByIdAndUpdate(honorarium._id, {
            status: HONORARIUM_STATUS.PROCESSED,
            processedAt: new Date(),
            processedBy: processedBy || undefined,
          });

          results.processed++;
          results.totalAmount += honorarium.amount;

        } catch (error) {
          results.failed++;
          results.errors.push({
            honorariumId: honorarium._id,
            error: error.message
          });
        }
      }

      console.log(`💳 Processed ${results.processed} pending honoraria, total: ₹${results.totalAmount}`);
      return results;

    } catch (error) {
      console.error('Process pending honoraria error:', error);
      throw error;
    }
  }
}

module.exports = new HonorariumService();
