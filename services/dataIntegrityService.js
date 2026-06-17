const User = require('../models/User');
const Well = require('../models/Well');
const { USER_ROLES } = require('../utils/constants');
const { buildStudentRemap, resolveMentorsByIds } = require('../utils/orphanUserRemap');

class DataIntegrityService {
  async getDuplicateMentorAssignments() {
    const [mentors, students] = await Promise.all([
      User.find({ role: USER_ROLES.MENTOR })
        .select('name email institutionName assignedStudents')
        .lean(),
      User.find({ role: USER_ROLES.STUDENT })
        .select('name email institutionName mentorId assignmentStatus')
        .lean(),
    ]);

    const studentById = new Map(students.map((student) => [String(student._id), student]));
    const mentorLinksByStudent = new Map();

    mentors.forEach((mentor) => {
      const mentorInfo = {
        _id: String(mentor._id),
        name: mentor.name,
        email: mentor.email,
        institutionName: mentor.institutionName || '',
      };

      (mentor.assignedStudents || []).forEach((studentId) => {
        const key = String(studentId);
        if (!studentById.has(key)) return;

        if (!mentorLinksByStudent.has(key)) {
          mentorLinksByStudent.set(key, { viaAssignedList: [], mentorIdMatch: null });
        }

        mentorLinksByStudent.get(key).viaAssignedList.push(mentorInfo);
      });
    });

    students.forEach((student) => {
      if (!student.mentorId) return;

      const key = String(student._id);
      if (!mentorLinksByStudent.has(key)) {
        mentorLinksByStudent.set(key, { viaAssignedList: [], mentorIdMatch: null });
      }

      const mentor = mentors.find((item) => String(item._id) === String(student.mentorId));
      mentorLinksByStudent.get(key).mentorIdMatch = mentor
        ? {
            _id: String(mentor._id),
            name: mentor.name,
            email: mentor.email,
            institutionName: mentor.institutionName || '',
          }
        : {
            _id: String(student.mentorId),
            name: '(missing mentor record)',
            email: '',
            institutionName: '',
          };
    });

    const duplicateAssignments = [];

    mentorLinksByStudent.forEach((links, studentId) => {
      const student = studentById.get(studentId);
      if (!student) return;

      const uniqueAssignedMentors = [...new Map(
        links.viaAssignedList.map((mentor) => [mentor._id, mentor])
      ).values()];

      if (uniqueAssignedMentors.length <= 1) return;

      const primaryMentor = links.mentorIdMatch
        || uniqueAssignedMentors[0]
        || null;
      const extraMentors = uniqueAssignedMentors.filter(
        (mentor) => !primaryMentor || mentor._id !== primaryMentor._id
      );

      duplicateAssignments.push({
        student: {
          _id: studentId,
          name: student.name,
          email: student.email,
          institutionName: student.institutionName || '',
          mentorId: student.mentorId ? String(student.mentorId) : null,
          assignmentStatus: student.assignmentStatus || 'unassigned',
        },
        primaryMentor,
        mentors: uniqueAssignedMentors,
        extraMentors,
        issue: links.mentorIdMatch
          ? 'Student appears on multiple mentor lists'
          : 'Student appears on multiple mentor lists and has no student.mentorId',
      });
    });

    duplicateAssignments.sort((left, right) => (
      String(left.student.name || '').localeCompare(String(right.student.name || ''), 'en-IN')
    ));

    return duplicateAssignments;
  }

  async getOrphanWellStudentConnections() {
    const orphanRows = await Well.aggregate([
      { $match: { studentId: { $exists: true, $ne: null } } },
      {
        $addFields: {
          studentIdKey: { $toString: '$studentId' },
          mentorIdKey: { $toString: '$mentorId' },
        },
      },
      { $match: { studentIdKey: { $ne: '' } } },
      {
        $lookup: {
          from: 'users',
          let: { studentIdKey: '$studentIdKey' },
          pipeline: [
            { $addFields: { userIdKey: { $toString: '$_id' } } },
            { $match: { $expr: { $eq: ['$userIdKey', '$$studentIdKey'] } } },
            { $project: { _id: 1, name: 1, email: 1, role: 1 } },
          ],
          as: 'linkedUser',
        },
      },
      {
        $addFields: {
          linkedUser: { $arrayElemAt: ['$linkedUser', 0] },
        },
      },
      {
        $match: {
          $or: [
            { linkedUser: { $exists: false } },
            { linkedUser: null },
            { 'linkedUser.role': { $ne: USER_ROLES.STUDENT } },
          ],
        },
      },
      {
        $project: {
          wellName: 1,
          address: 1,
          state: 1,
          district: 1,
          pincode: 1,
          mentorId: 1,
          mentorIdKey: 1,
          studentId: 1,
          studentIdKey: 1,
          mentorApprovalStatus: 1,
          createdAt: 1,
          approvalDate: 1,
          linkedUser: 1,
        },
      },
      { $sort: { createdAt: -1 } },
    ]);

    const staleStudentIds = orphanRows
      .filter((row) => !row.linkedUser)
      .map((row) => row.studentIdKey);
    const studentRemap = staleStudentIds.length
      ? await buildStudentRemap(staleStudentIds)
      : new Map();

    const students = await User.find({ role: USER_ROLES.STUDENT }).select('_id name email').lean();
    const studentById = new Map(students.map((student) => [String(student._id), student]));

    const mentorIds = [...new Set(
      orphanRows
        .map((row) => String(row.mentorIdKey || row.mentorId || ''))
        .filter(Boolean)
    )];
    const mentorMap = await resolveMentorsByIds(mentorIds, { role: USER_ROLES.MENTOR });

    return orphanRows.map((well) => {
      const staleStudentId = String(well.studentIdKey || well.studentId || '');
      const linkedUser = well.linkedUser || null;
      const suggestedStudentId = studentRemap.get(staleStudentId) || null;
      const suggestedStudent = suggestedStudentId
        ? studentById.get(String(suggestedStudentId))
        : null;
      const mentorId = String(well.mentorIdKey || well.mentorId || '');
      const mentorDoc = mentorMap.get(mentorId);

      let issue = 'Student ID not found in users table';
      if (linkedUser && linkedUser.role !== USER_ROLES.STUDENT) {
        issue = `Linked user exists but role is "${linkedUser.role}", not student`;
      }

      return {
        _id: String(well._id),
        wellName: well.wellName || '',
        address: well.address || '',
        state: well.state || '',
        district: well.district || '',
        pincode: well.pincode || '',
        mentorApprovalStatus: well.mentorApprovalStatus || 'pending',
        createdAt: well.createdAt || null,
        approvalDate: well.approvalDate || null,
        staleStudentId,
        issue,
        issueType: linkedUser ? 'wrong_role' : 'missing_user',
        linkedUser: linkedUser
          ? {
              _id: String(linkedUser._id),
              name: linkedUser.name || '',
              email: linkedUser.email || '',
              role: linkedUser.role || '',
            }
          : null,
        suggestedStudent: suggestedStudent
          ? {
              _id: String(suggestedStudent._id),
              name: suggestedStudent.name,
              email: suggestedStudent.email,
            }
          : null,
        mentor: mentorDoc
          ? {
              _id: mentorId,
              name: mentorDoc.name,
              email: mentorDoc.email,
            }
          : mentorId
            ? {
                _id: mentorId,
                name: '(missing mentor record)',
                email: '',
              }
            : null,
      };
    });
  }

  async getReport() {
    const [duplicateMentorAssignments, orphanWellStudents] = await Promise.all([
      this.getDuplicateMentorAssignments(),
      this.getOrphanWellStudentConnections(),
    ]);

    return {
      summary: {
        duplicateAssignmentCount: duplicateMentorAssignments.length,
        orphanWellStudentCount: orphanWellStudents.length,
        orphanWellStudentMissingUserCount: orphanWellStudents.filter(
          (well) => well.issueType === 'missing_user'
        ).length,
        orphanWellStudentWrongRoleCount: orphanWellStudents.filter(
          (well) => well.issueType === 'wrong_role'
        ).length,
        orphanWellStudentApprovedCount: orphanWellStudents.filter(
          (well) => well.mentorApprovalStatus === 'approved'
        ).length,
      },
      duplicateMentorAssignments,
      orphanWellStudents,
    };
  }
}

module.exports = new DataIntegrityService();
