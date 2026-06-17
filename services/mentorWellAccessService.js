const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { USER_ROLES } = require('../utils/constants');

const toObjectId = (id) => {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (id && typeof id === 'object' && id._id) return toObjectId(id._id);
  if (typeof id === 'string' && mongoose.Types.ObjectId.isValid(id)) {
    return new mongoose.Types.ObjectId(id);
  }
  return id;
};

const uniqueIds = (ids = []) => {
  const seen = new Set();
  return ids
    .filter(Boolean)
    .map((id) => toObjectId(id))
    .filter(Boolean)
    .filter((id) => {
      const key = String(id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

class MentorWellAccessService {
  async getMentorScope(mentorId) {
    const mentorObjectId = toObjectId(mentorId);
    const mentor = await User.findById(mentorObjectId)
      .populate('assignedStudents', 'name email phone institutionId institutionName mentorId')
      .lean();

    if (!mentor || mentor.role !== USER_ROLES.MENTOR) {
      throw new Error('Invalid mentor');
    }

    const assignedStudentIds = (mentor.assignedStudents || []).map((student) => student._id);
    const currentStudentIds = await User.distinct('_id', {
      role: USER_ROLES.STUDENT,
      mentorId: mentorObjectId
    });
    const studentScopeIds = uniqueIds([
      ...assignedStudentIds,
      ...currentStudentIds
    ]);
    const directWellStudentIds = await Well.distinct('studentId', { mentorId: mentorObjectId });
    const displayStudentIds = uniqueIds([
      ...studentScopeIds,
      ...directWellStudentIds
    ]);

    const wellQuery = studentScopeIds.length
      ? { $or: [{ mentorId: mentorObjectId }, { studentId: { $in: studentScopeIds } }] }
      : { mentorId: mentorObjectId };

    return {
      mentor,
      mentorObjectId,
      studentIds: displayStudentIds,
      studentScopeIds,
      wellQuery
    };
  }
}

module.exports = new MentorWellAccessService();
