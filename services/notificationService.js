const Notification = require('../models/Notification');
const User = require('../models/User');
const { logger } = require('../utils/logger');

class NotificationService {
  /**
   * Create notification for well submission (to mentor)
   */
  async notifyMentorOfWellSubmission(wellId, studentId, mentorId) {
    try {
      const student = await User.findById(studentId);
      
      await Notification.createNotification({
        userId: mentorId,
        type: 'well_pending_review',
        title: 'New Well Submission',
        message: `${student.name} has submitted a new well for your review`,
        data: {
          wellId,
          studentId,
          studentName: student.name,
          action: 'review_well'
        },
        priority: 'high'
      });

      logger.info('Notification sent to mentor', { mentorId, wellId });
    } catch (error) {
      logger.error('Failed to notify mentor:', error);
    }
  }

  /**
   * Create notification for well approval (to student and admin)
   */
  async notifyWellApproval(wellId, studentId, mentorId, adminIds = []) {
    try {
      const [student, mentor] = await Promise.all([
        User.findById(studentId),
        User.findById(mentorId)
      ]);

      // Notify student
      await Notification.createNotification({
        userId: studentId,
        type: 'well_approved',
        title: '✅ Well Approved!',
        message: `Your well has been approved by ${mentor.name}. Honorarium of ₹200 will be credited soon.`,
        data: {
          wellId,
          mentorId,
          mentorName: mentor.name,
          honorariumAmount: 200,
          action: 'view_well'
        },
        priority: 'high'
      });

      // Notify all admins
      const Admin = await User.find({ role: { $in: ['admin', 'superadmin'] }, isActive: true });
      
      for (const admin of Admin) {
        await Notification.createNotification({
          userId: admin._id,
          type: 'well_approved',
          title: 'Well Approved',
          message: `${mentor.name} approved well submitted by ${student.name}`,
          data: {
            wellId,
            studentId,
            studentName: student.name,
            mentorId,
            mentorName: mentor.name,
            action: 'view_well'
          },
          priority: 'normal'
        });
      }

      logger.info('Well approval notifications sent', { wellId, studentId, mentorId });
    } catch (error) {
      logger.error('Failed to send approval notifications:', error);
    }
  }

  /**
   * Create notification for well rejection (to student)
   */
  async notifyWellRejection(wellId, studentId, mentorId, remarks) {
    try {
      const mentor = await User.findById(mentorId);

      await Notification.createNotification({
        userId: studentId,
        type: 'well_rejected',
        title: '❌ Well Rejected',
        message: `Your well was rejected by ${mentor.name}. Reason: ${remarks}`,
        data: {
          wellId,
          mentorId,
          mentorName: mentor.name,
          remarks,
          action: 'view_well'
        },
        priority: 'high'
      });

      logger.info('Well rejection notification sent', { wellId, studentId, mentorId });
    } catch (error) {
      logger.error('Failed to send rejection notification:', error);
    }
  }

  /**
   * Create notification for honorarium credit
   */
  async notifyHonorariumCredit(userId, amount, wellId = null) {
    try {
      const user = await User.findById(userId);
      const isStudent = user.role === 'student';

      await Notification.createNotification({
        userId,
        type: 'honorarium_credited',
        title: '💰 Honorarium Credited',
        message: `₹${amount} has been credited to your account${isStudent ? ' for well approval' : ' for batch completion'}`,
        data: {
          amount,
          wellId,
          action: 'view_honorarium'
        },
        priority: 'high'
      });

      logger.info('Honorarium notification sent', { userId, amount });
    } catch (error) {
      logger.error('Failed to send honorarium notification:', error);
    }
  }

  /**
   * Create notification for student assignment (to mentor)
   */
  async notifyStudentAssignment(mentorId, studentIds) {
    try {
      const students = await User.find({ _id: { $in: studentIds } });
      const studentNames = students.map(s => s.name).join(', ');

      await Notification.createNotification({
        userId: mentorId,
        type: 'student_assigned',
        title: 'New Students Assigned',
        message: `${students.length} student(s) have been assigned to you: ${studentNames}`,
        data: {
          studentIds,
          studentCount: students.length,
          action: 'view_students'
        },
        priority: 'normal'
      });

      logger.info('Student assignment notification sent', { mentorId, studentCount: students.length });
    } catch (error) {
      logger.error('Failed to send assignment notification:', error);
    }
  }

  /**
   * Get user notifications with pagination
   */
  async getUserNotifications(userId, options = {}) {
    try {
      const {
        page = 1,
        limit = 20,
        unreadOnly = false
      } = options;

      const query = { userId };
      if (unreadOnly) {
        query.read = false;
      }

      const notifications = await Notification.find(query)
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip((page - 1) * limit)
        .lean();

      const total = await Notification.countDocuments(query);
      const unreadCount = await Notification.getUnreadCount(userId);

      return {
        notifications,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        },
        unreadCount
      };
    } catch (error) {
      logger.error('Failed to get notifications:', error);
      throw error;
    }
  }

  /**
   * Mark notification as read
   */
  async markAsRead(userId, notificationId) {
    try {
      const notification = await Notification.markAsRead(userId, notificationId);
      return notification;
    } catch (error) {
      logger.error('Failed to mark notification as read:', error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(userId) {
    try {
      await Notification.markAllAsRead(userId);
      return { success: true };
    } catch (error) {
      logger.error('Failed to mark all as read:', error);
      throw error;
    }
  }

  /**
   * Get unread count
   */
  async getUnreadCount(userId) {
    try {
      return await Notification.getUnreadCount(userId);
    } catch (error) {
      logger.error('Failed to get unread count:', error);
      return 0;
    }
  }

  /**
   * Delete old notifications (cleanup job)
   */
  async deleteOldNotifications(daysOld = 90) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const result = await Notification.deleteMany({
        createdAt: { $lt: cutoffDate },
        read: true
      });

      logger.info(`Deleted ${result.deletedCount} old notifications`);
      return result.deletedCount;
    } catch (error) {
      logger.error('Failed to delete old notifications:', error);
      return 0;
    }
  }
}

module.exports = new NotificationService();
