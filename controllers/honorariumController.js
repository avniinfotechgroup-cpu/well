const honorariumService = require('../services/honorariumService');
const { successResponse, errorResponse } = require('../utils/response');
const { MESSAGES, USER_ROLES } = require('../utils/constants');

class HonorariumController {
  /**
   * Get honorarium summary for current user
   * GET /api/honorarium/summary
   */
  async getHonorariumSummary(req, res) {
    try {
      const user = req.user;
      const summary = await honorariumService.getHonorariumSummary(user._id, user.role);

      return successResponse(
        res,
        { summary },
        'Honorarium summary retrieved successfully'
      );

    } catch (error) {
      console.error('Get honorarium summary error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get honorarium summary for specific user (admin access)
   * GET /api/honorarium/user/:userId
   */
  async getUserHonorariumSummary(req, res) {
    try {
      const { userId } = req.params;
      
      // Get user to determine role
      const User = require('../models/User');
      const user = await User.findById(userId);
      
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      const summary = await honorariumService.getHonorariumSummary(userId, user.role);

      return successResponse(
        res,
        { 
          summary,
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role
          }
        },
        'User honorarium summary retrieved successfully'
      );

    } catch (error) {
      console.error('Get user honorarium summary error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get honorarium report for institution
   * GET /api/honorarium/institution/:institutionId
   */
  async getInstitutionHonorariumReport(req, res) {
    try {
      const { institutionId } = req.params;
      const report = await honorariumService.getInstitutionHonorariumReport(institutionId);

      return successResponse(
        res,
        { report },
        'Institution honorarium report retrieved successfully'
      );

    } catch (error) {
      console.error('Get institution honorarium report error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get system-wide honorarium statistics
   * GET /api/honorarium/system-stats
   */
  async getSystemHonorariumStats(req, res) {
    try {
      const stats = await honorariumService.getSystemHonorariumStats();

      return successResponse(
        res,
        { stats },
        'System honorarium statistics retrieved successfully'
      );

    } catch (error) {
      console.error('Get system honorarium stats error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Process pending honoraria (batch processing)
   * POST /api/honorarium/process-pending
   */
  async processPendingHonoraria(req, res) {
    try {
      const result = await honorariumService.processPendingHonoraria(req.user?._id);

      return successResponse(
        res,
        result,
        `Processed ${result.processed} honoraria, total amount: ₹${result.totalAmount}`
      );

    } catch (error) {
      console.error('Process pending honoraria error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Process pending honoraria for selected students or mentors.
   * POST /api/honorarium/process-selected
   */
  async processSelectedHonoraria(req, res) {
    try {
      const userIds = Array.isArray(req.body?.userIds)
        ? [...new Set(req.body.userIds.map((id) => String(id)).filter(Boolean))]
        : [];
      const userRole = req.body?.userRole;

      if (!userIds.length) {
        return errorResponse(res, 'userIds array is required', 400);
      }

      if (!userRole || ![USER_ROLES.STUDENT, USER_ROLES.MENTOR].includes(userRole)) {
        return errorResponse(res, 'userRole must be student or mentor', 400);
      }

      const result = await honorariumService.processPendingHonorariaForUsers({
        userIds,
        userRole,
        processedBy: req.user?._id,
      });

      if (!result.processed) {
        return successResponse(
          res,
          result,
          'No pending honorarium records found for the selected user(s)'
        );
      }

      return successResponse(
        res,
        result,
        `Processed ${result.processed} honorarium record(s), total amount: ₹${result.totalAmount}`
      );
    } catch (error) {
      console.error('Process selected honoraria error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Export honorarium data (CSV/Excel)
   * GET /api/honorarium/export
   */
  async exportHonorariumData(req, res) {
    try {
      const { format = 'csv', institutionId, userRole, startDate, endDate } = req.query;

      // Build filter criteria
      const filters = {};
      if (institutionId) filters.institutionId = institutionId;
      if (userRole) filters.userRole = userRole;
      if (startDate || endDate) {
        filters.dateRange = {};
        if (startDate) filters.dateRange.start = new Date(startDate);
        if (endDate) filters.dateRange.end = new Date(endDate);
      }

      // Get honorarium data
      const Honorarium = require('../models/Honorarium');
      let query = Honorarium.find();

      if (filters.userRole) {
        query = query.where('userRole').equals(filters.userRole);
      }

      if (filters.dateRange) {
        if (filters.dateRange.start) {
          query = query.where('createdAt').gte(filters.dateRange.start);
        }
        if (filters.dateRange.end) {
          query = query.where('createdAt').lte(filters.dateRange.end);
        }
      }

      const honoraria = await query
        .populate('userId', 'name email institutionId')
        .populate('wellId', 'address wellType')
        .sort({ createdAt: -1 });

      // Filter by institution if specified
      let filteredHonoraria = honoraria;
      if (filters.institutionId) {
        filteredHonoraria = honoraria.filter(h => 
          h.userId && h.userId.institutionId === filters.institutionId
        );
      }

      if (format === 'csv') {
        // Generate CSV
        const csvData = this.generateCSV(filteredHonoraria);
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=honorarium-export-${Date.now()}.csv`);
        return res.send(csvData);
      } else {
        // Return JSON for other formats
        return successResponse(
          res,
          { 
            honoraria: filteredHonoraria,
            count: filteredHonoraria.length,
            filters
          },
          'Honorarium data exported successfully'
        );
      }

    } catch (error) {
      console.error('Export honorarium data error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Generate CSV data from honorarium records
   * @param {Array} honoraria - Honorarium records
   * @returns {String} CSV data
   */
  generateCSV(honoraria) {
    const headers = [
      'ID',
      'User Name',
      'User Email',
      'User Role',
      'Amount',
      'Status',
      'Description',
      'Well Address',
      'Batch Number',
      'Created Date',
      'Approved Date'
    ];

    const rows = honoraria.map(h => [
      h._id,
      h.userId?.name || 'N/A',
      h.userId?.email || 'N/A',
      h.userRole,
      h.amount,
      h.status,
      h.description,
      h.wellId?.address || (h.batchDetails ? `Batch of ${h.batchDetails.wellIds?.length} wells` : 'N/A'),
      h.batchDetails?.batchNumber || 'N/A',
      h.createdAt?.toISOString().split('T')[0] || 'N/A',
      h.approvedAt?.toISOString().split('T')[0] || 'N/A'
    ]);

    const csvContent = [headers, ...rows]
      .map(row => row.map(field => `"${field}"`).join(','))
      .join('\n');

    return csvContent;
  }
}

module.exports = new HonorariumController();