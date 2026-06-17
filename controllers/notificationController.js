const notificationService = require('../services/notificationService');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');

class NotificationController {
  /**
   * Get user notifications
   * GET /api/notifications
   */
  async getNotifications(req, res) {
    try {
      const userId = req.user._id;
      const { page = 1, limit = 20, unreadOnly = false } = req.query;

      const result = await notificationService.getUserNotifications(userId, {
        page: parseInt(page),
        limit: parseInt(limit),
        unreadOnly: unreadOnly === 'true'
      });

      return paginatedResponse(
        res,
        result.notifications,
        result.pagination,
        'Notifications retrieved successfully',
        { unreadCount: result.unreadCount }
      );
    } catch (error) {
      console.error('Get notifications error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get unread count
   * GET /api/notifications/unread-count
   */
  async getUnreadCount(req, res) {
    try {
      const userId = req.user._id;
      const count = await notificationService.getUnreadCount(userId);

      return successResponse(res, { count }, 'Unread count retrieved');
    } catch (error) {
      console.error('Get unread count error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Mark notification as read
   * PUT /api/notifications/:id/read
   */
  async markAsRead(req, res) {
    try {
      const userId = req.user._id;
      const { id } = req.params;

      const notification = await notificationService.markAsRead(userId, id);

      if (!notification) {
        return errorResponse(res, 'Notification not found', 404);
      }

      return successResponse(res, { notification }, 'Notification marked as read');
    } catch (error) {
      console.error('Mark as read error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Mark all notifications as read
   * PUT /api/notifications/mark-all-read
   */
  async markAllAsRead(req, res) {
    try {
      const userId = req.user._id;
      await notificationService.markAllAsRead(userId);

      return successResponse(res, null, 'All notifications marked as read');
    } catch (error) {
      console.error('Mark all as read error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Delete notification
   * DELETE /api/notifications/:id
   */
  async deleteNotification(req, res) {
    try {
      const userId = req.user._id;
      const { id } = req.params;

      const Notification = require('../models/Notification');
      const result = await Notification.findOneAndDelete({ _id: id, userId });

      if (!result) {
        return errorResponse(res, 'Notification not found', 404);
      }

      return successResponse(res, null, 'Notification deleted');
    } catch (error) {
      console.error('Delete notification error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
}

module.exports = new NotificationController();
