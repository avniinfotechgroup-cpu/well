require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Find students linked to more than one mentor via:
 * - appearing in multiple mentors' assignedStudents arrays
 * - mentorId pointing to one mentor while still listed under another
 */
(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const [mentors, students] = await Promise.all([
    User.find({ role: 'mentor' })
      .select('name email institutionName assignedStudents')
      .lean(),
    User.find({ role: 'student' })
      .select('name email institutionName mentorId assignmentStatus')
      .lean(),
  ]);

  const studentById = new Map(students.map((student) => [String(student._id), student]));
  const mentorLinksByStudent = new Map();

  mentors.forEach((mentor) => {
    const mentorInfo = {
      id: String(mentor._id),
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
    const key = String(student._id);
    if (!student.mentorId) return;

    if (!mentorLinksByStudent.has(key)) {
      mentorLinksByStudent.set(key, { viaAssignedList: [], mentorIdMatch: null });
    }

    const mentor = mentors.find((item) => String(item._id) === String(student.mentorId));
    mentorLinksByStudent.get(key).mentorIdMatch = mentor
      ? {
          id: String(mentor._id),
          name: mentor.name,
          email: mentor.email,
          institutionName: mentor.institutionName || '',
        }
      : {
          id: String(student.mentorId),
          name: '(missing mentor record)',
          email: '',
          institutionName: '',
        };
  });

  const duplicateAssignedList = [];
  const mentorIdMismatch = [];

  mentorLinksByStudent.forEach((links, studentId) => {
    const student = studentById.get(studentId);
    if (!student) return;

    const uniqueAssignedMentors = [...new Map(
      links.viaAssignedList.map((mentor) => [mentor.id, mentor])
    ).values()];

    if (uniqueAssignedMentors.length > 1) {
      duplicateAssignedList.push({
        studentId,
        name: student.name,
        email: student.email,
        institutionName: student.institutionName || '',
        mentorId: student.mentorId ? String(student.mentorId) : null,
        assignmentStatus: student.assignmentStatus,
        mentorsFromAssignedList: uniqueAssignedMentors,
        mentorFromStudentRecord: links.mentorIdMatch,
      });
    }

    if (links.mentorIdMatch && uniqueAssignedMentors.length > 0) {
      const assignedIds = new Set(uniqueAssignedMentors.map((mentor) => mentor.id));
      const mentorIdPointsToAssigned = assignedIds.has(links.mentorIdMatch.id);
      const extraAssignedMentors = uniqueAssignedMentors.filter(
        (mentor) => mentor.id !== links.mentorIdMatch.id
      );

      if (!mentorIdPointsToAssigned || extraAssignedMentors.length > 0) {
        mentorIdMismatch.push({
          studentId,
          name: student.name,
          email: student.email,
          mentorId: links.mentorIdMatch,
          mentorsFromAssignedList: uniqueAssignedMentors,
          issue: !mentorIdPointsToAssigned
            ? 'student.mentorId is not in any mentor assignedStudents list'
            : 'student.mentorId matches one mentor but student is also on another mentor list',
        });
      }
    }
  });

  console.log('=== Students on TWO OR MORE mentor assignedStudents lists ===');
  if (duplicateAssignedList.length === 0) {
    console.log('None found.');
  } else {
    duplicateAssignedList.forEach((row, index) => {
      console.log(`\n${index + 1}. ${row.name} <${row.email}>`);
      console.log(`   Student ID: ${row.studentId}`);
      console.log(`   student.mentorId: ${row.mentorFromStudentRecord?.name || row.mentorId || 'none'}`);
      console.log('   Listed under mentors:');
      row.mentorsFromAssignedList.forEach((mentor) => {
        console.log(`     - ${mentor.name} <${mentor.email}> [${mentor.id}]`);
      });
    });
  }

  console.log('\n=== mentorId vs assignedStudents mismatch ===');
  if (mentorIdMismatch.length === 0) {
    console.log('None found.');
  } else {
    mentorIdMismatch.forEach((row, index) => {
      console.log(`\n${index + 1}. ${row.name} <${row.email}>`);
      console.log(`   Issue: ${row.issue}`);
      console.log(`   student.mentorId -> ${row.mentorId.name} [${row.mentorId.id}]`);
      console.log('   assignedStudents lists:');
      row.mentorsFromAssignedList.forEach((mentor) => {
        console.log(`     - ${mentor.name} [${mentor.id}]`);
      });
    });
  }

  console.log('\n=== Summary ===');
  console.log(`Mentors checked: ${mentors.length}`);
  console.log(`Students checked: ${students.length}`);
  console.log(`Students on multiple mentor lists: ${duplicateAssignedList.length}`);
  console.log(`mentorId/list mismatches: ${mentorIdMismatch.length}`);

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
