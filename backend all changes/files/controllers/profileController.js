const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/response');
const { USER_ROLES } = require('../utils/constants');

const LOCATION_FIELDS = ['city', 'state'];

const normalizeLocationInput = (body = {}) => {
  const providedFields = LOCATION_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(body, field)
  );

  if (providedFields.length === 0) {
    return { error: 'At least one of city or state is required' };
  }

  const updates = {};

  for (const field of providedFields) {
    const value = body[field];

    if (typeof value !== 'string') {
      return { error: `${field} must be a string` };
    }

    const trimmed = value.trim();
    if (trimmed.length > 100) {
      return { error: `${field} cannot exceed 100 characters` };
    }

    updates[field] = trimmed;
  }

  return { updates };
};

const updateLocation = async (req, res) => {
  try {
    const role = req.user?.role;

    if (![USER_ROLES.STUDENT, USER_ROLES.MENTOR].includes(role)) {
      return errorResponse(res, 'Only students and mentors can update profile location', 403);
    }

    const { updates, error } = normalizeLocationInput(req.body);
    if (error) {
      return errorResponse(res, error, 400);
    }

    const setUpdates = { ...updates };

    if (role === USER_ROLES.STUDENT) {
      if (updates.city !== undefined) {
        setUpdates['aicteProfile.student_city'] = updates.city;
      }
      if (updates.state !== undefined) {
        setUpdates['aicteProfile.student_state'] = updates.state;
      }
    }

    const updatedUser = await User.findOneAndUpdate(
      { _id: req.user._id, role },
      { $set: setUpdates },
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      return errorResponse(res, 'Profile not found', 404);
    }

    return successResponse(
      res,
      {
        city: updatedUser.city || '',
        state: updatedUser.state || '',
        user: updatedUser
      },
      'Profile location updated successfully'
    );
  } catch (error) {
    console.error('Update profile location error:', error);
    return errorResponse(res, 'Failed to update profile location', 500);
  }
};

module.exports = {
  updateLocation
};
