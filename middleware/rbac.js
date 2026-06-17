const { errorResponse } = require('../utils/response');
const { USER_ROLES, MESSAGES } = require('../utils/constants');
const authService = require('../services/authService');

/**
 * Role-Based Access Control (RBAC) Middleware
 * Restricts access based on user roles and permissions
 */

/**
 * Require specific roles
 * @param {Array|String} allowedRoles - Array of allowed roles or single role
 * @returns {Function} Middleware function
 */
const requireRoles = (allowedRoles) => {
  // Convert single role to array
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, res, next) => {
    try {
      // Check if user is authenticated
      if (!req.user) {
        return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
      }

      // Check if user has required role
      if (!roles.includes(req.user.role)) {
        return errorResponse(
          res, 
          `Access denied. Required roles: ${roles.join(', ')}. Your role: ${req.user.role}`, 
          403
        );
      }

      next();

    } catch (error) {
      console.error('Role check error:', error);
      return errorResponse(res, 'Role validation failed', 500);
    }
  };
};

/**
 * Student-only access
 */
const requireStudent = requireRoles(USER_ROLES.STUDENT);

/**
 * Mentor-only access
 */
const requireMentor = requireRoles(USER_ROLES.MENTOR);

/**
 * Admin-only access
 */
const requireAdmin = requireRoles(USER_ROLES.ADMIN);

/**
 * Superadmin-only access
 */
const requireSuperadmin = requireRoles(USER_ROLES.SUPERADMIN);

/**
 * Admin or Superadmin access
 */
const requireAdminOrSuperadmin = requireRoles([USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN]);

/**
 * Mentor, Admin, or Superadmin access
 */
const requireMentorOrAdmin = requireRoles([USER_ROLES.MENTOR, USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN]);

/**
 * Any authenticated user (all roles)
 */
const requireAnyRole = requireRoles(Object.values(USER_ROLES));

/**
 * Permission-based access control
 * @param {String} action - Action to check permission for
 * @param {Function} resourceGetter - Function to get resource from request (optional)
 * @returns {Function} Middleware function
 */
const requirePermission = (action, resourceGetter = null) => {
  return async (req, res, next) => {
    try {
      // Check if user is authenticated
      if (!req.user) {
        return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
      }

      // Get resource if resourceGetter is provided
      let resource = null;
      if (resourceGetter && typeof resourceGetter === 'function') {
        try {
          resource = await resourceGetter(req);
        } catch (error) {
          console.error('Resource getter error:', error);
          return errorResponse(res, 'Failed to validate resource access', 500);
        }
      }

      // Check permission using auth service
      const hasPermission = authService.validatePermissions(req.user, action, resource);

      if (!hasPermission) {
        return errorResponse(
          res, 
          `Access denied. Insufficient permissions for action: ${action}`, 
          403
        );
      }

      // Attach resource to request if available
      if (resource) {
        req.resource = resource;
      }

      next();

    } catch (error) {
      console.error('Permission check error:', error);
      return errorResponse(res, 'Permission validation failed', 500);
    }
  };
};

/**
 * Resource ownership validation
 * Ensures user can only access their own resources
 */
const requireOwnership = (resourceType, ownershipField = 'userId') => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
      }

      let resource;
      const resourceId = req.params.id;

      // Get resource from database
      switch (resourceType) {
        case 'well':
          const Well = require('../models/Well');
          resource = await Well.findById(resourceId);
          break;
        case 'user':
          const User = require('../models/User');
          resource = await User.findById(resourceId);
          break;
        case 'honorarium':
          const Honorarium = require('../models/Honorarium');
          resource = await Honorarium.findById(resourceId);
          break;
        default:
          return errorResponse(res, 'Invalid resource type', 400);
      }

      if (!resource) {
        return errorResponse(res, `${resourceType} not found`, 404);
      }

      // Check ownership based on user role
      let isOwner = false;
      const userId = req.user._id.toString();

      switch (req.user.role) {
        case USER_ROLES.STUDENT:
          if (resourceType === 'well') {
            isOwner = resource.studentId.toString() === userId;
          } else if (resourceType === 'user') {
            isOwner = resource._id.toString() === userId;
          } else if (resourceType === 'honorarium') {
            isOwner = resource.userId.toString() === userId && resource.userRole === USER_ROLES.STUDENT;
          }
          break;

        case USER_ROLES.MENTOR:
          if (resourceType === 'well') {
            isOwner = resource.mentorId.toString() === userId;
          } else if (resourceType === 'user') {
            isOwner = resource._id.toString() === userId;
          } else if (resourceType === 'honorarium') {
            isOwner = resource.userId.toString() === userId && resource.userRole === USER_ROLES.MENTOR;
          }
          break;

        case USER_ROLES.ADMIN:
        case USER_ROLES.SUPERADMIN:
          // Admins can access all resources
          isOwner = true;
          break;
      }

      if (!isOwner) {
        return errorResponse(res, 'Access denied. You can only access your own resources.', 403);
      }

      // Attach resource to request
      req.resource = resource;
      next();

    } catch (error) {
      console.error('Ownership validation error:', error);
      return errorResponse(res, 'Ownership validation failed', 500);
    }
  };
};

/**
 * Institution-based access control
 * Ensures users can only access resources from their institution
 */
const requireSameInstitution = (resourceType) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
      }

      // Superadmins can access all institutions
      if (req.user.role === USER_ROLES.SUPERADMIN) {
        return next();
      }

      let resource;
      const resourceId = req.params.id;

      // Get resource from database
      switch (resourceType) {
        case 'user':
          const User = require('../models/User');
          resource = await User.findById(resourceId);
          break;
        case 'well':
          const Well = require('../models/Well');
          resource = await Well.findById(resourceId).populate('studentId', 'institutionId');
          break;
        default:
          return errorResponse(res, 'Invalid resource type', 400);
      }

      if (!resource) {
        return errorResponse(res, `${resourceType} not found`, 404);
      }

      // Check institution match
      let resourceInstitutionId;
      if (resourceType === 'user') {
        resourceInstitutionId = resource.institutionId;
      } else if (resourceType === 'well') {
        resourceInstitutionId = resource.studentId.institutionId;
      }

      if (resourceInstitutionId !== req.user.institutionId) {
        return errorResponse(res, 'Access denied. Resource belongs to different institution.', 403);
      }

      req.resource = resource;
      next();

    } catch (error) {
      console.error('Institution validation error:', error);
      return errorResponse(res, 'Institution validation failed', 500);
    }
  };
};

/**
 * Business rule validation middleware
 * Validates business rules before allowing actions
 */
const validateBusinessRules = (action) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
      }

      const User = require('../models/User');
      
      try {
        await User.validateBusinessRules(req.user._id, action);
        next();
      } catch (businessRuleError) {
        return errorResponse(res, businessRuleError.message, 422);
      }

    } catch (error) {
      console.error('Business rule validation error:', error);
      return errorResponse(res, 'Business rule validation failed', 500);
    }
  };
};

/**
 * Dynamic permission checker
 * Checks permissions based on request context
 */
const checkDynamicPermission = (permissionChecker) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return errorResponse(res, MESSAGES.ERROR.UNAUTHORIZED, 401);
      }

      const hasPermission = await permissionChecker(req.user, req);

      if (!hasPermission) {
        return errorResponse(res, 'Access denied', 403);
      }

      next();

    } catch (error) {
      console.error('Dynamic permission check error:', error);
      return errorResponse(res, 'Permission check failed', 500);
    }
  };
};

/**
 * Audit logging middleware
 * Logs access attempts for security auditing
 */
const auditAccess = (action) => {
  return (req, res, next) => {
    try {
      const auditData = {
        timestamp: new Date(),
        userId: req.user?._id,
        userRole: req.user?.role,
        action,
        resource: req.params.id,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        success: true // Will be updated if request fails
      };

      // Log the access attempt
      console.log('Access audit:', JSON.stringify(auditData));

      // Store original res.json to capture response status
      const originalJson = res.json;
      res.json = function(data) {
        auditData.success = res.statusCode < 400;
        auditData.statusCode = res.statusCode;
        
        // In production, store audit logs in database
        if (process.env.NODE_ENV === 'production') {
          // TODO: Store in audit log collection
        }

        return originalJson.call(this, data);
      };

      next();

    } catch (error) {
      console.error('Audit logging error:', error);
      next(); // Don't fail request due to audit logging issues
    }
  };
};

module.exports = {
  requireRoles,
  requireStudent,
  requireMentor,
  requireAdmin,
  requireSuperadmin,
  requireAdminOrSuperadmin,
  requireMentorOrAdmin,
  requireAnyRole,
  requirePermission,
  requireOwnership,
  requireSameInstitution,
  validateBusinessRules,
  checkDynamicPermission,
  auditAccess
};