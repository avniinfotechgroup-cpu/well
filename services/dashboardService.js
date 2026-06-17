const Well = require('../models/Well');
const User = require('../models/User');
const Honorarium = require('../models/Honorarium');
const mentorWellAccessService = require('./mentorWellAccessService');
const { USER_ROLES, APPROVAL_STATUS, BUSINESS_RULES, HONORARIUM_STATUS } = require('../utils/constants');
const {
  getMentorEligibleBatchesFromVerifiedStudents,
  getMentorEligibleHonorariumFromVerifiedStudents,
  getMentorBatchProgress,
  getStudentEligibleHonorarium,
} = require('../utils/honorariumCalculator');
const { mergeRowsByCanonicalState, getDisplayStateName: getCanonicalDisplayStateName } = require('../utils/indianStates');
const { cache } = require('../utils/cache');
const { logger } = require('../utils/logger');

class DashboardService {
  /**
   * Get student dashboard data
   * @param {String} studentId - Student ID
   * @returns {Object} Student dashboard data
   */
  async getStudentDashboard(studentId) {
    try {
      // ⚠️ CACHE DISABLED FOR REAL-TIME UPDATES
      // Dashboard data must reflect approval changes immediately
      // const cachedData = cache.getDashboard(studentId, 'student');
      // if (cachedData) {
      //   logger.debug(`Dashboard cache hit for student ${studentId}`);
      //   return cachedData;
      // }

      // Validate and convert studentId to ObjectId
      const mongoose = require('mongoose');
      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        throw new Error('Invalid student ID format');
      }
      const studentObjectId = new mongoose.Types.ObjectId(studentId);

      // Get student information (populate mentorId so we can return mentor details)
      const student = await User.findById(studentObjectId).populate('mentorId', 'name email phone institutionId');
      if (!student || student.role !== USER_ROLES.STUDENT) {
        throw new Error('Invalid student');
      }

      // Get well statistics for student (optimized query)
      const wellStats = await Well.aggregate([
        { $match: { studentId: studentObjectId } },
        {
          $group: {
            _id: '$mentorApprovalStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      const dashboard = {
        student: {
          id: student._id,
          name: student.name,
          email: student.email,
          institutionId: student.institutionId,
          // Mentor assigned to this student (null if not yet assigned)
          mentor: student.mentorId ? {
            id: student.mentorId._id,
            name: student.mentorId.name,
            email: student.mentorId.email,
            phone: student.mentorId.phone || null
          } : null
        },
        wells: {
          total: 0,
          pending: 0,
          approved: 0,
          rejected: 0,
          remaining: BUSINESS_RULES.MAX_WELLS_PER_STUDENT
        },
        honorarium: {
          totalEarned: 0,  // computed below after well stats are processed
          approvedWells: 0,
          perApproval: BUSINESS_RULES.STUDENT_HONORARIUM
        },
        progress: {
          submissionProgress: 0,
          approvalRate: 0
        }
      };

      // Process well statistics - SOURCE OF TRUTH for counts
      wellStats.forEach(stat => {
        dashboard.wells[stat._id] = stat.count;
        dashboard.wells.total += stat.count;
      });

      console.log(`📊 Dashboard - Student ${studentId} - Total wells: ${dashboard.wells.total}, Approved: ${dashboard.wells.approved || 0}, Pending: ${dashboard.wells.pending || 0}`);

      // Earnings = approved wells × ₹200 (source of truth: actual well approval count)
      const approvedCount = dashboard.wells.approved || 0;
      dashboard.honorarium.totalEarned = approvedCount * BUSINESS_RULES.STUDENT_HONORARIUM;
      dashboard.honorarium.approvedWells = approvedCount;

      // Rejected wells remain visible as history, but they should not consume
      // the student's active submission quota when the student reuploads.
      const activeSubmissionCount = (dashboard.wells.pending || 0) + (dashboard.wells.approved || 0);
      dashboard.wells.remaining = Math.max(0, BUSINESS_RULES.MAX_WELLS_PER_STUDENT - activeSubmissionCount);

      // Calculate progress metrics
      dashboard.progress.submissionProgress = (activeSubmissionCount / BUSINESS_RULES.MAX_WELLS_PER_STUDENT) * 100;
      dashboard.progress.approvalRate = dashboard.wells.total > 0 
        ? (dashboard.wells.approved / dashboard.wells.total) * 100 
        : 0;

      // Get recent wells
      dashboard.recentWells = await Well.find({ studentId: studentObjectId })
        .populate('mentorId', 'name')
        .sort({ createdAt: -1 })
        .limit(5)
        .select('address state district pincode latitude longitude images wellType primaryUsage mentorApprovalStatus createdAt mentorRemarks');

      // Get honorarium transactions
      dashboard.recentHonoraria = await Honorarium.find({ 
        userId: studentObjectId, 
        userRole: USER_ROLES.STUDENT 
      })
        .populate('wellId', 'address')
        .sort({ createdAt: -1 })
        .limit(5)
        .select('amount status description createdAt wellId');

      // ⚠️ CACHE DISABLED FOR REAL-TIME UPDATES
      // cache.setDashboard(studentId, 'student', dashboard);
      // logger.debug(`Dashboard cached for student ${studentId}`);

      return dashboard;

    } catch (error) {
      console.error('Student dashboard error:', error);
      throw error;
    }
  }

  /**
   * Get mentor dashboard data
   * @param {String} mentorId - Mentor ID
   * @returns {Object} Mentor dashboard data
   */
  async getMentorDashboard(mentorId) {
    try {
      console.log('📊 getMentorDashboard - mentorId:', mentorId);

      // Convert mentorId to ObjectId if it's a string
      const mongoose = require('mongoose');
      let mentorObjectId = mentorId;
      if (typeof mentorId === 'string' && mongoose.Types.ObjectId.isValid(mentorId)) {
        mentorObjectId = new mongoose.Types.ObjectId(mentorId);
      }
      
      console.log('📊 getMentorDashboard - mentorObjectId:', mentorObjectId);

      const { mentor, studentIds: accessibleStudentIds, wellQuery: mentorWellMatch } =
        await mentorWellAccessService.getMentorScope(mentorObjectId);

      console.log('✅ Mentor found:', mentor.name);

      const accessibleStudents = accessibleStudentIds.length
        ? await User.find({ _id: { $in: accessibleStudentIds }, role: USER_ROLES.STUDENT })
          .select('name email phone institutionId institutionName mentorId')
          .lean()
        : [];

      // Include both direct well assignments and student-level assignments so old
      // or reassigned records do not disappear from mentor counts.
      const wellStats = await Well.aggregate([
        { $match: mentorWellMatch },
        {
          $group: {
            _id: '$mentorApprovalStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      console.log('✅ Well stats:', wellStats);

      // Get student statistics
      const studentStats = await Well.aggregate([
        { $match: mentorWellMatch },
        {
          $group: {
            _id: '$studentId',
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
            }
          }
        }
      ]);

      console.log('✅ Student stats:', studentStats);

      const dashboard = {
        mentor: {
          id: mentor._id,
          name: mentor.name,
          email: mentor.email,
          institutionId: mentor.institutionId
        },
        students: {
          total: accessibleStudents.length,
          active: accessibleStudents.length,
          capacity: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
          remaining: Math.max(0, BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - accessibleStudents.length)
        },
        wells: {
          total: 0,
          pending: 0,
          approved: 0,
          rejected: 0
        },
        honorarium: {
          totalEarned: mentor.totalHonorariumEarned || 0,
          batchCount: mentor.honorariumBatchesCount || 0,
          nextBatchProgress: 0
        },
        workload: {
          averageWellsPerStudent: 0,
          approvalRate: 0,
          pendingReviews: 0
        }
      };

      // Process well statistics
      wellStats.forEach(stat => {
        dashboard.wells[stat._id] = stat.count;
        dashboard.wells.total += stat.count;
      });

      dashboard.workload.pendingReviews = dashboard.wells.pending;
      dashboard.workload.approvalRate = dashboard.wells.total > 0 
        ? (dashboard.wells.approved / dashboard.wells.total) * 100 
        : 0;

      const studentStatsById = new Map(
        studentStats.map((stat) => [String(stat._id), stat])
      );
      const approvedByStudentId = new Map(
        studentStats.map((stat) => [String(stat._id), stat.approvedWells || 0])
      );
      const batchProgress = getMentorBatchProgress(
        accessibleStudents.map((student) => student._id),
        approvedByStudentId
      );
      dashboard.honorarium.nextBatchProgress = Math.min(
        batchProgress.verifiedStudentsCount,
        BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR
      );
      dashboard.honorarium.studentsRemainingForBatch = batchProgress.studentsRemainingForBatch;
      dashboard.honorarium.isBatchReady = batchProgress.isBatchReady;

      const getSubmissionStatus = (stat) => {
        if (!stat || !stat.totalWells) return 'no_submission';
        if (stat.pendingWells > 0) return 'pending_review';
        if ((stat.approvedWells + stat.rejectedWells) === stat.totalWells) return 'reviewed';
        return 'in_progress';
      };

      // Full list of accessible students (including those with zero submissions)
      dashboard.assignedStudents = accessibleStudents.map((s) => {
        const stat = studentStatsById.get(String(s._id));
        const totalWells = stat?.totalWells || 0;
        const approvedWells = stat?.approvedWells || 0;
        const pendingWells = stat?.pendingWells || 0;
        const rejectedWells = stat?.rejectedWells || 0;

        return {
          id: s._id,
          name: s.name,
          email: s.email,
          phone: s.phone || null,
          institutionId: s.institutionId || null,
          totalWells,
          approvedWells,
          pendingWells,
          rejectedWells,
          submissionStatus: getSubmissionStatus({ totalWells, approvedWells, pendingWells, rejectedWells })
        };
      });

      // Process student statistics (only those who submitted wells)
      dashboard.studentDetails = studentStats.map(stat => {
        const student = accessibleStudents.find(s => s._id.toString() === stat._id.toString());
        return {
          studentId: stat._id,
          studentName: student ? student.name : 'Unknown',
          totalWells: stat.totalWells,
          approvedWells: stat.approvedWells,
          pendingWells: stat.pendingWells,
          completionRate: (stat.totalWells / BUSINESS_RULES.MAX_WELLS_PER_STUDENT) * 100
        };
      });

      dashboard.workload.averageWellsPerStudent = dashboard.students.total > 0 
        ? dashboard.wells.total / dashboard.students.total 
        : 0;

      dashboard.recentSubmittedWells = await Well.find(mentorWellMatch)
        .populate('studentId', 'name email institutionId institutionName')
        .sort({ createdAt: -1 })
        .limit(20)
        .select('wellName address state district riskIndicators images createdAt studentId mentorApprovalStatus wellType');

      // Get pending wells for review
      dashboard.pendingWells = await Well.find({ 
        ...mentorWellMatch,
        mentorApprovalStatus: APPROVAL_STATUS.PENDING 
      })
        .populate('studentId', 'name email')
        .sort({ createdAt: 1 }) // Oldest first
        .limit(10)
        .select('address wellType createdAt studentId images');

      // Get recent approvals
      dashboard.recentApprovals = await Well.find({ 
        ...mentorWellMatch,
        mentorApprovalStatus: { $in: [APPROVAL_STATUS.APPROVED, APPROVAL_STATUS.REJECTED] }
      })
        .populate('studentId', 'name')
        .sort({ approvalDate: -1, rejectionDate: -1 })
        .limit(5)
        .select('address wellType mentorApprovalStatus approvalDate rejectionDate studentId mentorRemarks');

      return dashboard;

    } catch (error) {
      console.error('Mentor dashboard error:', error);
      throw error;
    }
  }

  /**
   * Get admin analytics dashboard
   * @param {Object} filters - Optional filters
   * @returns {Object} Admin analytics data
   */
  async getAdminAnalytics(filters = {}) {
    try {
      // Overall progress toward target
      const overallStats = await Well.aggregate([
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
            }
          }
        }
      ]);

      const stats = overallStats[0] || {
        totalWells: 0,
        approvedWells: 0,
        pendingWells: 0,
        rejectedWells: 0
      };

      const dashboard = {
        progress: {
          target: BUSINESS_RULES.TARGET_WELLS,
          approved: stats.approvedWells,
          total: stats.totalWells,
          pending: stats.pendingWells,
          rejected: stats.rejectedWells,
          percentage: (stats.approvedWells / BUSINESS_RULES.TARGET_WELLS) * 100,
          remaining: BUSINESS_RULES.TARGET_WELLS - stats.approvedWells
        },
        users: await this.getUserStatistics(),
        geographic: await this.getGeographicDistribution(),
        wellTypes: await this.getWellTypeDistribution(),
        financial: await this.getFinancialSummary(),
        timeline: await this.getTimelineData(),
        performance: await this.getPerformanceMetrics()
      };

      return dashboard;

    } catch (error) {
      console.error('Admin analytics error:', error);
      throw error;
    }
  }

  /**
   * Get user statistics
   * @returns {Object} User statistics
   */
  async getUserStatistics() {
    try {
      const userStats = await User.aggregate([
        {
          $group: {
            _id: '$role',
            count: { $sum: 1 },
            active: {
              $sum: {
                $cond: [{ $eq: ['$isActive', true] }, 1, 0]
              }
            }
          }
        }
      ]);

      const stats = {
        total: 0,
        students: { total: 0, active: 0 },
        mentors: { total: 0, active: 0 },
        admins: { total: 0, active: 0 }
      };

      userStats.forEach(stat => {
        stats.total += stat.count;
        
        if (stat._id === USER_ROLES.STUDENT) {
          stats.students = { total: stat.count, active: stat.active };
        } else if (stat._id === USER_ROLES.MENTOR) {
          stats.mentors = { total: stat.count, active: stat.active };
        } else if ([USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(stat._id)) {
          stats.admins.total += stat.count;
          stats.admins.active += stat.active;
        }
      });

      return stats;

    } catch (error) {
      console.error('User statistics error:', error);
      throw error;
    }
  }

  /**
   * Get geographic distribution of wells
   * @returns {Object} Geographic distribution
   */
  async getGeographicDistribution() {
    try {
      const buildStatusCounts = () => ({
        totalWells: { $sum: 1 },
        approvedWells: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.APPROVED] }, 1, 0],
          },
        },
        rejectedWells: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.REJECTED] }, 1, 0],
          },
        },
        pendingWells: {
          $sum: {
            $cond: [
              { $in: ['$mentorApprovalStatus', [APPROVAL_STATUS.APPROVED, APPROVAL_STATUS.REJECTED]] },
              0,
              1,
            ],
          },
        },
      });

      const [stateDistribution, districtDistribution] = await Promise.all([
        Well.aggregate([
          {
            $addFields: {
              stateRaw: {
                $trim: {
                  input: { $ifNull: ['$state', ''] },
                },
              },
            },
          },
          { $match: { stateRaw: { $ne: '' } } },
          {
            $group: {
              _id: { $toLower: '$stateRaw' },
              state: { $first: '$stateRaw' },
              ...buildStatusCounts(),
            },
          },
          { $sort: { totalWells: -1 } },
        ]),
        Well.aggregate([
          {
            $addFields: {
              stateRaw: {
                $trim: {
                  input: { $ifNull: ['$state', ''] },
                },
              },
              districtRaw: {
                $trim: {
                  input: { $ifNull: ['$district', ''] },
                },
              },
            },
          },
          {
            $match: {
              stateRaw: { $ne: '' },
              districtRaw: { $ne: '' },
            },
          },
          {
            $group: {
              _id: {
                state: { $toLower: '$stateRaw' },
                district: { $toLower: '$districtRaw' },
              },
              state: { $first: '$stateRaw' },
              district: { $first: '$districtRaw' },
              ...buildStatusCounts(),
            },
          },
          { $sort: { totalWells: -1 } },
        ]),
      ]);

      const mapStateRow = (item) => {
        const totalWells = Number(item.totalWells) || 0;
        const approvedWells = Number(item.approvedWells) || 0;
        const rejectedWells = Number(item.rejectedWells) || 0;
        const pendingWells = Number(item.pendingWells) || 0;

        return {
          state: item.state || item._id,
          totalWells,
          approvedWells,
          pendingWells,
          rejectedWells,
          approvalRate: totalWells > 0 ? (approvedWells / totalWells) * 100 : 0,
        };
      };

      const states = mergeRowsByCanonicalState(stateDistribution.map(mapStateRow));
      const districts = districtDistribution.map((item) => {
        const row = mapStateRow(item);
        return {
          state: getCanonicalDisplayStateName(item.state || item._id?.state),
          district: item.district || item._id?.district,
          totalWells: row.totalWells,
          approvedWells: row.approvedWells,
          pendingWells: row.pendingWells,
          rejectedWells: row.rejectedWells,
          approvalRate: row.approvalRate,
        };
      });

      const totals = states.reduce((acc, row) => {
        acc.totalWells += row.totalWells;
        acc.approvedWells += row.approvedWells;
        acc.pendingWells += row.pendingWells;
        acc.rejectedWells += row.rejectedWells;
        return acc;
      }, {
        totalWells: 0,
        approvedWells: 0,
        pendingWells: 0,
        rejectedWells: 0,
      });

      return {
        states,
        districts,
        totals,
      };

    } catch (error) {
      console.error('Geographic distribution error:', error);
      throw error;
    }
  }

  /**
   * Get well type distribution
   * @returns {Object} Well type distribution
   */
  async getWellTypeDistribution() {
    try {
      const distribution = await Well.aggregate([
        {
          $group: {
            _id: '$wellType',
            count: { $sum: 1 },
            approved: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.APPROVED] }, 1, 0]
              }
            },
            avgDepth: { $avg: '$depth' },
            avgWaterLevel: { $avg: '$waterLevel' }
          }
        },
        { $sort: { count: -1 } }
      ]);

      return distribution.map(item => ({
        wellType: item._id,
        count: item.count,
        approved: item.approved,
        approvalRate: item.count > 0 ? (item.approved / item.count) * 100 : 0,
        avgDepth: Math.round(item.avgDepth * 100) / 100,
        avgWaterLevel: Math.round(item.avgWaterLevel * 100) / 100
      }));

    } catch (error) {
      console.error('Well type distribution error:', error);
      throw error;
    }
  }

  /**
   * Get financial summary
   * @returns {Object} Financial summary
   */
  async getFinancialSummary() {
    try {
      const [approvedByStudent, honorariumStats, mentors] = await Promise.all([
        Well.aggregate([
          { $match: { mentorApprovalStatus: APPROVAL_STATUS.APPROVED } },
          { $addFields: { studentIdKey: { $toString: '$studentId' } } },
          { $group: { _id: '$studentIdKey', approvedWellsCount: { $sum: 1 } } },
        ]),
        Honorarium.aggregate([
          {
            $group: {
              _id: {
                userRole: '$userRole',
                hasProcessedAt: { $cond: [{ $ne: ['$processedAt', null] }, true, false] },
                hasPaidAt: { $cond: [{ $ne: ['$paidAt', null] }, true, false] },
              },
              totalAmount: { $sum: '$amount' },
              count: { $sum: 1 },
            },
          },
        ]),
        User.find({ role: USER_ROLES.MENTOR, isActive: true })
          .select('assignedStudents')
          .lean(),
      ]);

      let studentEligible = 0;
      let studentPayableCount = 0;
      approvedByStudent.forEach((item) => {
        const payableWells = Math.min(item.approvedWellsCount || 0, BUSINESS_RULES.MAX_WELLS_PER_STUDENT);
        studentPayableCount += payableWells;
        studentEligible += getStudentEligibleHonorarium(item.approvedWellsCount);
      });

      let mentorEligible = 0;
      let mentorBatchCount = 0;
      for (const mentor of mentors) {
        const assignedStudentIds = await User.distinct('_id', {
          role: USER_ROLES.STUDENT,
          isActive: true,
          $or: [
            { mentorId: mentor._id },
            { _id: { $in: Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents : [] } },
          ],
        });

        if (!assignedStudentIds.length) continue;

        const approvedCounts = await Well.aggregate([
          {
            $match: {
              mentorApprovalStatus: APPROVAL_STATUS.APPROVED,
              studentId: { $in: assignedStudentIds },
            },
          },
          { $group: { _id: '$studentId', approvedWellsCount: { $sum: 1 } } },
        ]);
        const approvedByStudentId = new Map(
          approvedCounts.map((item) => [String(item._id), item.approvedWellsCount || 0])
        );

        const batches = getMentorEligibleBatchesFromVerifiedStudents(
          assignedStudentIds,
          approvedByStudentId
        );
        mentorBatchCount += batches;
        mentorEligible += getMentorEligibleHonorariumFromVerifiedStudents(
          assignedStudentIds,
          approvedByStudentId
        );
      }

      const settledByRole = {
        [USER_ROLES.STUDENT]: 0,
        [USER_ROLES.MENTOR]: 0,
      };

      honorariumStats.forEach((item) => {
        const role = item._id.userRole;
        if (item._id.hasProcessedAt || item._id.hasPaidAt) {
          settledByRole[role] = (settledByRole[role] || 0) + item.totalAmount;
        }
      });

      const studentPending = Math.max(0, studentEligible - (settledByRole[USER_ROLES.STUDENT] || 0));
      const mentorPending = Math.max(0, mentorEligible - (settledByRole[USER_ROLES.MENTOR] || 0));

      return {
        total: {
          amount: studentEligible + mentorEligible,
          approved: (settledByRole[USER_ROLES.STUDENT] || 0) + (settledByRole[USER_ROLES.MENTOR] || 0),
          pending: studentPending + mentorPending,
          transactions: studentPayableCount + mentorBatchCount,
        },
        students: {
          amount: studentEligible,
          approved: settledByRole[USER_ROLES.STUDENT] || 0,
          pending: studentPending,
          count: studentPayableCount,
        },
        mentors: {
          amount: mentorEligible,
          approved: settledByRole[USER_ROLES.MENTOR] || 0,
          pending: mentorPending,
          batches: mentorBatchCount,
        },
      };

    } catch (error) {
      console.error('Financial summary error:', error);
      throw error;
    }
  }

  /**
   * Get timeline data for progress tracking
   * @returns {Object} Timeline data
   */
  async getTimelineData() {
    try {
      // Get daily submission and approval data for last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const timelineData = await Well.aggregate([
        { $match: { createdAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }
            },
            submissions: { $sum: 1 },
            approvals: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.APPROVED] }, 1, 0]
              }
            }
          }
        },
        { $sort: { '_id.date': 1 } }
      ]);

      return timelineData.map(item => ({
        date: item._id.date,
        submissions: item.submissions,
        approvals: item.approvals
      }));

    } catch (error) {
      console.error('Timeline data error:', error);
      throw error;
    }
  }

  /**
   * Get performance metrics
   * @returns {Object} Performance metrics
   */
  async getPerformanceMetrics() {
    try {
      // Average approval time
      const approvalTimes = await Well.aggregate([
        { 
          $match: { 
            mentorApprovalStatus: APPROVAL_STATUS.APPROVED,
            approvalDate: { $exists: true }
          } 
        },
        {
          $project: {
            approvalTime: {
              $divide: [
                { $subtract: ['$approvalDate', '$createdAt'] },
                1000 * 60 * 60 * 24 // Convert to days
              ]
            }
          }
        },
        {
          $group: {
            _id: null,
            avgApprovalTime: { $avg: '$approvalTime' },
            minApprovalTime: { $min: '$approvalTime' },
            maxApprovalTime: { $max: '$approvalTime' }
          }
        }
      ]);

      // Mentor performance
      const mentorPerformance = await Well.aggregate([
        {
          $group: {
            _id: '$mentorId',
            totalReviews: { $sum: 1 },
            approvals: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.APPROVED] }, 1, 0]
              }
            },
            rejections: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.REJECTED] }, 1, 0]
              }
            },
            pending: {
              $sum: {
                $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.PENDING] }, 1, 0]
              }
            }
          }
        },
        {
          $project: {
            totalReviews: 1,
            approvals: 1,
            rejections: 1,
            pending: 1,
            approvalRate: {
              $cond: [
                { $gt: ['$totalReviews', 0] },
                { $multiply: [{ $divide: ['$approvals', '$totalReviews'] }, 100] },
                0
              ]
            }
          }
        },
        { $sort: { totalReviews: -1 } }
      ]);

      const approvalTimeStats = approvalTimes[0] || {
        avgApprovalTime: 0,
        minApprovalTime: 0,
        maxApprovalTime: 0
      };

      return {
        approvalTime: {
          average: Math.round(approvalTimeStats.avgApprovalTime * 100) / 100,
          minimum: Math.round(approvalTimeStats.minApprovalTime * 100) / 100,
          maximum: Math.round(approvalTimeStats.maxApprovalTime * 100) / 100
        },
        mentorPerformance: mentorPerformance.slice(0, 10), // Top 10 mentors
        systemHealth: {
          totalMentors: mentorPerformance.length,
          activeMentors: mentorPerformance.filter(m => m.totalReviews > 0).length,
          avgApprovalRate: mentorPerformance.length > 0 
            ? mentorPerformance.reduce((sum, m) => sum + m.approvalRate, 0) / mentorPerformance.length 
            : 0
        }
      };

    } catch (error) {
      console.error('Performance metrics error:', error);
      throw error;
    }
  }

  /**
   * Export dashboard data
   * @param {String} type - Export type (wells, users, honorarium)
   * @param {Object} filters - Export filters
   * @returns {Object} Export data
   */
  async exportData(type, filters = {}) {
    try {
      switch (type) {
        case 'wells':
          return await this.exportWellsData(filters);
        case 'users':
          return await this.exportUsersData(filters);
        case 'honorarium':
          return await this.exportHonorariumData(filters);
        default:
          throw new Error('Invalid export type');
      }
    } catch (error) {
      console.error('Export data error:', error);
      throw error;
    }
  }

  /**
   * Export wells data
   * @param {Object} filters - Export filters
   * @returns {Array} Wells data
   */
  async exportWellsData(filters) {
    try {
      let query = Well.find();

      // Apply filters
      if (filters.state) query = query.where('state').equals(filters.state);
      if (filters.district) query = query.where('district').equals(filters.district);
      if (filters.wellType) query = query.where('wellType').equals(filters.wellType);
      if (filters.status) query = query.where('mentorApprovalStatus').equals(filters.status);
      if (filters.startDate) query = query.where('createdAt').gte(new Date(filters.startDate));
      if (filters.endDate) query = query.where('createdAt').lte(new Date(filters.endDate));

      const wells = await query
        .populate('studentId', 'name email institutionId')
        .populate('mentorId', 'name email')
        .sort({ createdAt: -1 });

      return wells.map(well => ({
        id: well._id,
        studentName: well.studentId?.name,
        studentEmail: well.studentId?.email,
        mentorName: well.mentorId?.name,
        address: well.address,
        state: well.state,
        district: well.district,
        wellType: well.wellType,
        depth: well.depth,
        waterLevel: well.waterLevel,
        operationalStatus: well.operationalStatus,
        approvalStatus: well.mentorApprovalStatus,
        submissionDate: well.createdAt,
        approvalDate: well.approvalDate,
        honorariumEligible: well.mentorApprovalStatus === APPROVAL_STATUS.APPROVED
      }));

    } catch (error) {
      console.error('Export wells data error:', error);
      throw error;
    }
  }

  /**
   * Export users data
   * @param {Object} filters - Export filters
   * @returns {Array} Users data
   */
  async exportUsersData(filters) {
    try {
      let query = User.find();

      if (filters.role) query = query.where('role').equals(filters.role);
      if (filters.institutionId) query = query.where('institutionId').equals(filters.institutionId);
      if (filters.isActive !== undefined) query = query.where('isActive').equals(filters.isActive);

      const users = await query.sort({ createdAt: -1 });

      return users.map(user => ({
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        institutionId: user.institutionId,
        isActive: user.isActive,
        wellsSubmitted: user.wellsSubmitted,
        totalHonorariumEarned: user.totalHonorariumEarned || 0,
        joinDate: user.createdAt
      }));

    } catch (error) {
      console.error('Export users data error:', error);
      throw error;
    }
  }

  /**
   * Export honorarium data
   * @param {Object} filters - Export filters
   * @returns {Array} Honorarium data
   */
  async exportHonorariumData(filters) {
    try {
      let query = Honorarium.find();

      if (filters.userRole) query = query.where('userRole').equals(filters.userRole);
      if (filters.status) query = query.where('status').equals(filters.status);
      if (filters.startDate) query = query.where('createdAt').gte(new Date(filters.startDate));
      if (filters.endDate) query = query.where('createdAt').lte(new Date(filters.endDate));

      const honoraria = await query
        .populate('userId', 'name email institutionId')
        .populate('wellId', 'address wellType')
        .sort({ createdAt: -1 });

      return honoraria.map(h => ({
        id: h._id,
        userName: h.userId?.name,
        userEmail: h.userId?.email,
        userRole: h.userRole,
        amount: h.amount,
        status: h.status,
        description: h.description,
        wellAddress: h.wellId?.address,
        batchNumber: h.batchDetails?.batchNumber,
        createdDate: h.createdAt,
        approvedDate: h.approvedAt
      }));

    } catch (error) {
      console.error('Export honorarium data error:', error);
      throw error;
    }
  }
}

module.exports = new DashboardService();
