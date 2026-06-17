const User = require('../models/User');
const { USER_ROLES, BUSINESS_RULES } = require('../utils/constants');
const { cache } = require('../utils/cache');

class AssignmentService {
  /**
   * Create random bunches and assign teachers
   * @param {String} institutionId - Institution ID
   * @returns {Object} Assignment result
   */
  async createRandomBunches(institutionId) {
    try {
      // Get UNASSIGNED active students from the institution (mentorId not set)
      const students = await User.find({
        role: USER_ROLES.STUDENT,
        institutionId: institutionId,
        isActive: true,
        $or: [{ mentorId: null }, { mentorId: { $exists: false } }]
      });

      if (students.length === 0) {
        throw new Error('No unassigned students found for this institution');
      }

      // Get all active mentors from the institution
      const mentors = await User.find({
        role: USER_ROLES.MENTOR,
        institutionId: institutionId,
        isActive: true
      });

      if (mentors.length === 0) {
        throw new Error('No mentors found for this institution');
      }

      // Only use mentors that still have capacity (< 10 students)
      const availableMentors = mentors.filter(m => (m.assignedStudents?.length || 0) < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR);
      if (availableMentors.length === 0) {
        throw new Error('All mentors in this institution are at full capacity (10 students each)');
      }

      // Shuffle students randomly
      const shuffledStudents = this.shuffleArray([...students]);

      // Create bunches of max N students (capped by remaining capacity per mentor)
      const bunches = this.createBunches(shuffledStudents, BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR);

      // Assign mentors to bunches (round-robin)
      const assignments = [];
      
      for (let i = 0; i < bunches.length; i++) {
        const bunch = bunches[i];
        const mentor = availableMentors[i % availableMentors.length]; // Round-robin among available mentors

        // Update mentor's assigned students
        const studentIds = bunch.map(s => s._id);
        
        await User.findByIdAndUpdate(mentor._id, {
          $addToSet: { assignedStudents: { $each: studentIds } }
        });

        // Also set mentorId on each student so admin/mentor can see assignments
        await User.updateMany(
          { _id: { $in: studentIds } },
          { $set: { mentorId: mentor._id, assignmentStatus: 'assigned' } }
        );

        // Invalidate cached dashboards so students immediately see their mentor
        studentIds.forEach(id => cache.invalidateDashboard(id.toString(), 'student'));
        // Also invalidate mentor's own cached dashboard
        cache.invalidateDashboard(mentor._id.toString(), 'mentor');

        assignments.push({
          mentorId: mentor._id,
          mentorName: mentor.name,
          mentorEmail: mentor.email,
          students: bunch.map(s => ({
            studentId: s._id,
            studentName: s.name,
            studentEmail: s.email
          })),
          bunchNumber: i + 1
        });
      }

      return {
        success: true,
        institutionId,
        totalStudents: students.length,
        totalMentors: availableMentors.length,
        bunchesCreated: bunches.length,
        assignments: assignments
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Shuffle array randomly (Fisher-Yates algorithm)
   * @param {Array} array - Array to shuffle
   * @returns {Array} Shuffled array
   */
  shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * Create bunches from array
   * @param {Array} array - Array to split
   * @param {Number} bunchSize - Size of each bunch
   * @returns {Array} Array of bunches
   */
  createBunches(array, bunchSize) {
    const bunches = [];
    for (let i = 0; i < array.length; i += bunchSize) {
      bunches.push(array.slice(i, i + bunchSize));
    }
    return bunches;
  }

  /**
   * Assign specific students to a mentor
   * @param {String} mentorId - Mentor ID
   * @param {Array} studentIds - Array of student IDs
   * @returns {Object} Assignment result
   */
  async assignStudentsToMentor(mentorId, studentIds) {
    try {
      const mentor = await User.findById(mentorId);
      
      if (!mentor || mentor.role !== USER_ROLES.MENTOR) {
        throw new Error('Invalid mentor');
      }

      const currentStudentCount = mentor.assignedStudents ? mentor.assignedStudents.length : 0;
      
      if (currentStudentCount + studentIds.length > BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        throw new Error(`Mentor can only have maximum ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR} students`);
      }

      // Verify all students are from same institution
      const students = await User.find({
        _id: { $in: studentIds },
        role: USER_ROLES.STUDENT
      });

      const differentInstitution = students.some(s => s.institutionId !== mentor.institutionId);
      
      if (differentInstitution) {
        throw new Error('Cannot assign students from different institution to this mentor');
      }

      // Update mentor's assigned students
      await User.findByIdAndUpdate(mentorId, {
        $addToSet: { assignedStudents: { $each: studentIds } }
      });

      await User.updateMany(
        { _id: { $in: studentIds }, role: USER_ROLES.STUDENT },
        { $set: { mentorId: mentor._id, assignmentStatus: 'assigned' } }
      );

      return {
        success: true,
        mentorId,
        studentsAssigned: studentIds.length
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Get active mentors from the same institution for a student.
   * @param {String} studentId
   * @returns {Object}
   */
  async getMatchedMentorsForStudent(studentId) {
    const student = await User.findOne({ _id: studentId, role: USER_ROLES.STUDENT })
      .select('name email institutionId mentorId assignmentStatus isActive')
      .lean();

    if (!student) {
      throw new Error('Student not found');
    }

    const mentors = await User.find({
      role: USER_ROLES.MENTOR,
      institutionId: student.institutionId,
      isActive: true,
    })
      .select('name email institutionId assignedStudents isActive')
      .lean();

    const currentMentorId = student.mentorId ? String(student.mentorId) : null;
    const enrichedMentors = mentors
      .map((mentor) => {
        const assignedCount = Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.length : 0;
        const availableSlots = Math.max(0, BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR - assignedCount);
        const isCurrentMentor = currentMentorId === String(mentor._id);

        return {
          _id: mentor._id,
          name: mentor.name,
          email: mentor.email,
          institutionId: mentor.institutionId,
          assignedCount,
          availableSlots,
          isCurrentMentor,
          canAssign: isCurrentMentor || availableSlots > 0,
        };
      })
      .sort((a, b) => {
        if (a.isCurrentMentor && !b.isCurrentMentor) return -1;
        if (!a.isCurrentMentor && b.isCurrentMentor) return 1;
        return a.assignedCount - b.assignedCount;
      });

    return {
      student,
      mentors: enrichedMentors,
      totalMatched: enrichedMentors.length,
      assignableCount: enrichedMentors.filter((mentor) => mentor.canAssign).length,
    };
  }

  /**
   * Get matched mentors for multiple students.
   * @param {Array<String>} studentIds
   * @returns {Object}
   */
  async getMatchedMentorsForStudents(studentIds = []) {
    const normalizedIds = [...new Set(
      (Array.isArray(studentIds) ? studentIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )];

    const students = [];
    const failed = [];

    for (const studentId of normalizedIds) {
      try {
        const result = await this.getMatchedMentorsForStudent(studentId);
        students.push({
          studentId,
          ...result,
        });
      } catch (error) {
        failed.push({
          studentId,
          error: error.message,
        });
      }
    }

    return {
      totalRequested: normalizedIds.length,
      totalResolved: students.length,
      students,
      failed,
    };
  }

  /**
   * Manually assign/reassign a student to a mentor from the same institution.
   * @param {String} studentId
   * @param {String} mentorId
   * @returns {Object}
   */
  async assignStudentToMentorManually(studentId, mentorId) {
    const student = await User.findOne({ _id: studentId, role: USER_ROLES.STUDENT }).select('name email institutionId mentorId assignmentStatus isActive');
    if (!student) {
      throw new Error('Student not found');
    }

    if (!student.isActive) {
      throw new Error('Cannot assign inactive student');
    }

    const mentor = await User.findOne({ _id: mentorId, role: USER_ROLES.MENTOR }).select('name email institutionId assignedStudents isActive');
    if (!mentor) {
      throw new Error('Mentor not found');
    }

    if (!mentor.isActive) {
      throw new Error('Selected mentor is inactive');
    }

    if (String(student.institutionId || '') !== String(mentor.institutionId || '')) {
      throw new Error('Student and mentor must belong to the same institution');
    }

    const previousMentorId = student.mentorId ? String(student.mentorId) : null;
    const newMentorId = String(mentor._id);

    if (previousMentorId === newMentorId) {
      return {
        studentId: String(student._id),
        mentorId: newMentorId,
        previousMentorId,
        changed: false,
      };
    }

    const assignedCount = Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.length : 0;
    if (assignedCount >= BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
      throw new Error(`Mentor can only have maximum ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR} students`);
    }

    if (previousMentorId) {
      await User.findByIdAndUpdate(previousMentorId, {
        $pull: { assignedStudents: student._id },
      });
      cache.invalidateDashboard(previousMentorId, 'mentor');
    }

    await User.findByIdAndUpdate(mentor._id, {
      $addToSet: { assignedStudents: student._id },
    });

    student.mentorId = mentor._id;
    student.assignmentStatus = 'assigned';
    await student.save();

    cache.invalidateDashboard(String(student._id), 'student');
    cache.invalidateDashboard(String(mentor._id), 'mentor');

    return {
      studentId: String(student._id),
      mentorId: String(mentor._id),
      previousMentorId,
      changed: true,
      student: {
        _id: String(student._id),
        name: student.name,
        email: student.email,
        institutionId: student.institutionId,
        assignmentStatus: student.assignmentStatus,
      },
      mentor: {
        _id: String(mentor._id),
        name: mentor.name,
        email: mentor.email,
        institutionId: mentor.institutionId,
      },
    };
  }

  /**
   * Remove a student from a mentor without deleting the student account.
   * @param {String} mentorId
   * @param {String} studentId
   * @returns {Object}
   */
  async unassignStudentFromMentor(mentorId, studentId) {
    const mentor = await User.findOne({ _id: mentorId, role: USER_ROLES.MENTOR })
      .select('name email assignedStudents');
    if (!mentor) {
      throw new Error('Mentor not found');
    }

    const student = await User.findOne({ _id: studentId, role: USER_ROLES.STUDENT })
      .select('name email mentorId assignmentStatus');
    if (!student) {
      throw new Error('Student not found');
    }

    const mentorIdString = String(mentor._id);
    const studentMentorId = student.mentorId ? String(student.mentorId) : null;
    const mentorHasStudent = Array.isArray(mentor.assignedStudents)
      && mentor.assignedStudents.some((id) => String(id) === String(student._id));

    if (studentMentorId !== mentorIdString && !mentorHasStudent) {
      return {
        mentorId: mentorIdString,
        studentId: String(student._id),
        changed: false,
      };
    }

    await User.findByIdAndUpdate(mentor._id, {
      $pull: { assignedStudents: student._id },
    });

    if (studentMentorId === mentorIdString) {
      student.mentorId = null;
      student.assignmentStatus = 'unassigned';
      await student.save();
    }

    cache.invalidateDashboard(String(student._id), 'student');
    cache.invalidateDashboard(mentorIdString, 'mentor');

    return {
      mentorId: mentorIdString,
      studentId: String(student._id),
      changed: true,
      student: {
        _id: String(student._id),
        name: student.name,
        email: student.email,
        assignmentStatus: student.assignmentStatus,
      },
      mentor: {
        _id: mentorIdString,
        name: mentor.name,
        email: mentor.email,
      },
    };
  }

  /**
   * Remove the current mentor assignment for a student.
   * @param {String} studentId
   * @returns {Object}
   */
  async unassignStudent(studentId) {
    const student = await User.findOne({ _id: studentId, role: USER_ROLES.STUDENT })
      .select('name email mentorId assignmentStatus');

    if (!student) {
      throw new Error('Student not found');
    }

    if (!student.mentorId) {
      if (student.assignmentStatus !== 'unassigned') {
        student.assignmentStatus = 'unassigned';
        await student.save();
      }

      return {
        studentId: String(student._id),
        mentorId: null,
        changed: false,
        student: {
          _id: String(student._id),
          name: student.name,
          email: student.email,
          assignmentStatus: student.assignmentStatus,
        },
      };
    }

    return this.unassignStudentFromMentor(String(student.mentorId), String(student._id));
  }

  /**
   * Manually assign/reassign multiple students to mentors.
   * @param {Array<{studentId: String, mentorId: String}>} assignments
   * @returns {Object}
   */
  async assignStudentsToMentorsBulk(assignments = []) {
    const normalized = [];
    const failed = [];

    const rawAssignments = Array.isArray(assignments) ? assignments : [];
    const latestByStudent = new Map();

    rawAssignments.forEach((item) => {
      const studentId = String(item?.studentId || '').trim();
      const mentorId = String(item?.mentorId || '').trim();

      if (!studentId || !mentorId) {
        failed.push({
          studentId,
          mentorId,
          error: 'studentId and mentorId are required',
        });
        return;
      }

      latestByStudent.set(studentId, { studentId, mentorId });
    });

    normalized.push(...latestByStudent.values());

    const successful = [];

    for (const item of normalized) {
      try {
        const result = await this.assignStudentToMentorManually(item.studentId, item.mentorId);
        successful.push(result);
      } catch (error) {
        failed.push({
          studentId: item.studentId,
          mentorId: item.mentorId,
          error: error.message,
        });
      }
    }

    return {
      totalRequested: normalized.length,
      totalSuccessful: successful.length,
      totalFailed: failed.length,
      successful,
      failed,
    };
  }

  /**
   * Get assignment statistics for an institution
   * @param {String} institutionId - Institution ID
   * @returns {Object} Statistics
   */
  async getAssignmentStats(institutionId) {
    try {
      const students = await User.countDocuments({
        role: USER_ROLES.STUDENT,
        institutionId,
        isActive: true
      });

      const mentors = await User.find({
        role: USER_ROLES.MENTOR,
        institutionId,
        isActive: true
      });

      const unassignedStudents = await User.countDocuments({
        role: USER_ROLES.STUDENT,
        institutionId,
        isActive: true,
        '_id': { $nin: mentors.flatMap(m => m.assignedStudents || []) }
      });

      const mentorStats = mentors.map(m => ({
        mentorId: m._id,
        mentorName: m.name,
        assignedCount: m.assignedStudents ? m.assignedStudents.length : 0,
        capacity: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR
      }));

      return {
        institutionId,
        totalStudents: students,
        totalMentors: mentors.length,
        unassignedStudents,
        mentorStats
      };

    } catch (error) {
      throw error;
    }
  }
}

module.exports = new AssignmentService();
