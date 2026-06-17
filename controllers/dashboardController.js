const dashboardService = require('../services/dashboardService');
const { successResponse, errorResponse } = require('../utils/response');
const { MESSAGES, USER_ROLES } = require('../utils/constants');

class DashboardController {
  /**
   * Get student dashboard
   * GET /api/dashboard/student
   */
  async getStudentDashboard(req, res) {
    try {
      const user = req.user;

      // Ensure user is a student or admin accessing specific student
      let studentId;
      if (user.role === USER_ROLES.STUDENT) {
        studentId = user._id;
      } else if ([USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role) && req.query.studentId) {
        studentId = req.query.studentId;
      } else {
        return errorResponse(res, 'Access denied', 403);
      }

      const dashboard = await dashboardService.getStudentDashboard(studentId);

      return successResponse(
        res,
        { dashboard },
        'Student dashboard retrieved successfully'
      );

    } catch (error) {
      console.error('Get student dashboard error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get mentor dashboard
   * GET /api/dashboard/mentor
   */
  async getMentorDashboard(req, res) {
    try {
      const user = req.user;

      // Ensure user is a mentor or admin accessing specific mentor
      let mentorId;
      if (user.role === USER_ROLES.MENTOR) {
        mentorId = user._id;
      } else if ([USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role) && req.query.mentorId) {
        mentorId = req.query.mentorId;
      } else {
        return errorResponse(res, 'Access denied', 403);
      }

      const dashboard = await dashboardService.getMentorDashboard(mentorId);

      return successResponse(
        res,
        { dashboard },
        'Mentor dashboard retrieved successfully'
      );

    } catch (error) {
      console.error('Get mentor dashboard error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get admin analytics dashboard
   * GET /api/dashboard/admin
   */
  async getAdminAnalytics(req, res) {
    try {
      const user = req.user;

      // Ensure user is admin or superadmin
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const filters = req.query;
      const analytics = await dashboardService.getAdminAnalytics(filters);

      return successResponse(
        res,
        { analytics },
        'Admin analytics retrieved successfully'
      );

    } catch (error) {
      console.error('Get admin analytics error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get geographic distribution
   * GET /api/dashboard/geographic
   */
  async getGeographicDistribution(req, res) {
    try {
      const user = req.user;

      // Ensure user has appropriate access
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN, USER_ROLES.MENTOR].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const distribution = await dashboardService.getGeographicDistribution();

      return successResponse(
        res,
        { distribution },
        'Geographic distribution retrieved successfully'
      );

    } catch (error) {
      console.error('Get geographic distribution error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get well type distribution
   * GET /api/dashboard/well-types
   */
  async getWellTypeDistribution(req, res) {
    try {
      const user = req.user;

      // Ensure user has appropriate access
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN, USER_ROLES.MENTOR].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const distribution = await dashboardService.getWellTypeDistribution();

      return successResponse(
        res,
        { distribution },
        'Well type distribution retrieved successfully'
      );

    } catch (error) {
      console.error('Get well type distribution error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get financial summary
   * GET /api/dashboard/financial
   */
  async getFinancialSummary(req, res) {
    try {
      const user = req.user;

      // Ensure user is admin or superadmin
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const summary = await dashboardService.getFinancialSummary();

      return successResponse(
        res,
        { summary },
        'Financial summary retrieved successfully'
      );

    } catch (error) {
      console.error('Get financial summary error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get timeline data
   * GET /api/dashboard/timeline
   */
  async getTimelineData(req, res) {
    try {
      const user = req.user;

      // Ensure user has appropriate access
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN, USER_ROLES.MENTOR].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const timeline = await dashboardService.getTimelineData();

      return successResponse(
        res,
        { timeline },
        'Timeline data retrieved successfully'
      );

    } catch (error) {
      console.error('Get timeline data error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get performance metrics
   * GET /api/dashboard/performance
   */
  async getPerformanceMetrics(req, res) {
    try {
      const user = req.user;

      // Ensure user is admin or superadmin
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const metrics = await dashboardService.getPerformanceMetrics();

      return successResponse(
        res,
        { metrics },
        'Performance metrics retrieved successfully'
      );

    } catch (error) {
      console.error('Get performance metrics error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Export dashboard data
   * GET /api/dashboard/export
   */
  async exportData(req, res) {
    try {
      const user = req.user;

      // Ensure user is admin or superadmin
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      const { type, format = 'json', ...filters } = req.query;

      if (!type || !['wells', 'users', 'honorarium'].includes(type)) {
        return errorResponse(res, 'Invalid export type. Must be: wells, users, or honorarium', 400);
      }

      const data = await dashboardService.exportData(type, filters);

      if (format === 'csv') {
        // Generate CSV
        const csvData = this.generateCSV(data, type);
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=${type}-export-${Date.now()}.csv`);
        return res.send(csvData);
      } else {
        // Return JSON
        return successResponse(
          res,
          { 
            data,
            count: data.length,
            type,
            filters
          },
          `${type} data exported successfully`
        );
      }

    } catch (error) {
      console.error('Export data error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Generate CSV data from export results
   * @param {Array} data - Export data
   * @param {String} type - Export type
   * @returns {String} CSV data
   */
  generateCSV(data, type) {
    if (data.length === 0) return '';

    // Get headers from first object
    const headers = Object.keys(data[0]);

    // Generate CSV content
    const csvContent = [
      headers.join(','),
      ...data.map(row => 
        headers.map(header => {
          const value = row[header];
          // Handle dates, objects, and special characters
          if (value instanceof Date) {
            return `"${value.toISOString().split('T')[0]}"`;
          } else if (typeof value === 'object' && value !== null) {
            return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
          } else {
            return `"${String(value || '').replace(/"/g, '""')}"`;
          }
        }).join(',')
      )
    ].join('\n');

    return csvContent;
  }

  /**
   * Get system health status
   * GET /api/dashboard/health
   */
  async getSystemHealth(req, res) {
    try {
      const user = req.user;

      // Ensure user is admin or superadmin
      if (![USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role)) {
        return errorResponse(res, 'Access denied', 403);
      }

      // Get basic system health metrics
      const health = {
        timestamp: new Date(),
        status: 'healthy',
        services: {
          database: 'connected',
          storage: 'available',
          ai: 'available'
        },
        metrics: {
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          version: process.version
        }
      };

      // Check database connection
      try {
        const mongoose = require('mongoose');
        if (mongoose.connection.readyState !== 1) {
          health.services.database = 'disconnected';
          health.status = 'degraded';
        }
      } catch (error) {
        health.services.database = 'error';
        health.status = 'unhealthy';
      }

      // Check AI service health
      try {
        const aiAnalysisService = require('../services/aiAnalysisService');
        const aiHealth = await aiAnalysisService.getServiceHealth();
        health.services.ai = aiHealth.status;
        if (aiHealth.status !== 'healthy') {
          health.status = 'degraded';
        }
      } catch (error) {
        health.services.ai = 'error';
        health.status = 'degraded';
      }

      return successResponse(
        res,
        { health },
        'System health retrieved successfully'
      );

    } catch (error) {
      console.error('Get system health error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
}

module.exports = new DashboardController();