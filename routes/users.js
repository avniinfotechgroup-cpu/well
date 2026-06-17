const express = require('express');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const { requireAdminOrSuperadmin, requireMentorOrAdmin } = require('../middleware/rbac');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');
const { USER_ROLES } = require('../utils/constants');
const bcrypt = require('bcryptjs');
const emailService = require('../services/emailService');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');

const router = express.Router();

const isMentorOrTeacher = (role) => role === 'mentor' || role === 'teacher';

const getActionMessages = ({ action, actorName, reason = '' }) => {
  const byAdminText = actorName ? ` by ${actorName}` : '';

  if (action === 'activate') {
    return {
      title: 'Account Activated',
      message: `Your account has been activated${byAdminText}. You can sign in now.`,
      priority: 'normal'
    };
  }

  if (action === 'deactivate') {
    return {
      title: 'Account Deactivated',
      message: `Your account has been deactivated${byAdminText}.${reason ? ` Reason: ${reason}` : ''}`,
      priority: 'high'
    };
  }

  return {
    title: 'Account Deleted',
    message: `Your account has been deleted${byAdminText}.${reason ? ` Reason: ${reason}` : ''}`,
    priority: 'urgent'
  };
};

const triggerAccountActionCommunication = async ({ action, user, actorName, reason = '' }) => {
  const { title, message, priority } = getActionMessages({ action, actorName, reason });
  const tasks = [
    Notification.createNotification({
      userId: user._id,
      type: 'system_announcement',
      title,
      message,
      data: {
        action,
        reason,
        performedBy: actorName || null,
        at: new Date().toISOString()
      },
      priority
    })
  ];

  if (isMentorOrTeacher(user.role)) {
    if (action === 'activate') {
      tasks.push(emailService.sendMentorActivationEmail({ name: user.name, email: user.email }));
    } else if (action === 'deactivate') {
      tasks.push(emailService.sendMentorDeactivationEmail({
        name: user.name,
        email: user.email,
        reason
      }));
    } else if (action === 'delete') {
      tasks.push(emailService.sendMentorDeletionEmail({
        name: user.name,
        email: user.email,
        reason
      }));
    }
  }

  const results = await Promise.allSettled(tasks);
  const hasRejectedTask = results.some(result => result.status === 'rejected');

  if (hasRejectedTask) {
    const errors = results
      .filter(result => result.status === 'rejected')
      .map(result => result.reason?.message || 'Communication task failed');
    console.error('Account action communication failure:', { action, userId: user._id, errors });
  }

  return {
    notificationAttempted: true,
    emailAttempted: isMentorOrTeacher(user.role)
  };
};

// All users routes require authentication
router.use(auth);

/**
 * GET /api/users
 * List users with optional role/status filters
 * Mentors can see students; admins see all
 */
router.get('/', requireMentorOrAdmin, async (req, res) => {
  try {
    const {
      role,
      isActive,
      search,
      page = 1,
      limit = 50,
      institutionId
    } = req.query;

    const query = {};
    if (role) query.role = role;
    if (isActive !== undefined) query.isActive = isActive === 'true';
    if (institutionId) query.institutionId = institutionId;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select('-password')
      .populate('assignedStudents', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return res.json({
      success: true,
      data: {
        users,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      },
      message: 'Users retrieved successfully'
    });
  } catch (error) {
    console.error('Get users error:', error);
    return errorResponse(res, error.message, 500);
  }
});

/**
 * GET /api/users/:id
 * Get single user by ID
 */
router.get('/:id', requireMentorOrAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password')
      .populate('assignedStudents', 'name email wellsSubmitted');

    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    return successResponse(res, { user }, 'User retrieved successfully');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
});

/**
 * POST /api/users
 * Create user (admin only)
 */
router.post('/', requireAdminOrSuperadmin, async (req, res) => {
  try {
    const { name, email, password, role, institutionId } = req.body;

    if (!name || !email || !password || !role || !institutionId) {
      return errorResponse(res, 'name, email, password, role, institutionId are required', 400);
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return errorResponse(res, 'User with this email already exists', 409);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ name, email, password: hashedPassword, role, institutionId });
    await user.save();

    const userObj = user.toObject();
    delete userObj.password;

    return successResponse(res, { user: userObj }, 'User created successfully', 201);
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
});

/**
 * PUT /api/users/:id
 * Update user (admin only)
 */
router.put('/:id', requireAdminOrSuperadmin, async (req, res) => {
  try {
    const allowed = ['name', 'email', 'role', 'isActive', 'institutionId'];
    const updates = {};
    allowed.forEach(field => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, { user }, 'User updated successfully');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
});

/**
 * PUT /api/users/:id/activate
 * Activate user
 */
router.put('/:id/activate', requireAdminOrSuperadmin, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: true },
      { new: true }
    ).select('-password');
    if (!user) return errorResponse(res, 'User not found', 404);

    const communication = await triggerAccountActionCommunication({
      action: 'activate',
      user,
      actorName: req.user?.name || req.user?.email || ''
    });

    return successResponse(res, { user, communication }, 'User activated. Notification and email processed.');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
});

/**
 * PUT /api/users/:id/deactivate
 * Deactivate user
 */
router.put('/:id/deactivate', requireAdminOrSuperadmin, async (req, res) => {
  try {
    const reason = (req.body && typeof req.body.reason === 'string') ? req.body.reason.trim() : '';
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    ).select('-password');
    if (!user) return errorResponse(res, 'User not found', 404);

    const communication = await triggerAccountActionCommunication({
      action: 'deactivate',
      user,
      actorName: req.user?.name || req.user?.email || '',
      reason
    });

    return successResponse(res, { user, communication }, 'User deactivated. Notification and email processed.');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
});

/**
 * DELETE /api/users/:id
 * Delete user (admin only)
 */
router.delete('/:id', requireAdminOrSuperadmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) return errorResponse(res, 'User not found', 404);

    const reason = (req.body && typeof req.body.reason === 'string') ? req.body.reason.trim() : '';

    const communication = await triggerAccountActionCommunication({
      action: 'delete',
      user,
      actorName: req.user?.name || req.user?.email || '',
      reason
    });

    AuditLog.createLog({
      userId: req.user?._id,
      action: 'user_deleted',
      resource: 'user',
      resourceId: user._id,
      metadata: {
        deletedEmail: user.email,
        deletedName: user.name,
        deletedRole: user.role,
        reason,
        performedBy: req.user?.email || req.user?.name || null
      }
    }).catch((err) => {
      console.error('Failed to create delete audit log:', err.message);
    });

    await User.findByIdAndDelete(req.params.id);

    return successResponse(res, { communication }, 'User deleted successfully. Notification and email processed.');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
});

module.exports = router;
