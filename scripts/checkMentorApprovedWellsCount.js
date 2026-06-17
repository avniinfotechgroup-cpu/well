require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const {
  buildApprovedWellsCountPipeline,
  buildApprovedWellsCountByMentorPipeline,
  mapApprovedWellsCounts,
} = require('../utils/wellQueries');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const mentors = await User.find({ role: 'mentor' }).select('name assignedStudents').lean();
  const mentorIds = mentors.map((mentor) => mentor._id);
  const studentsByMentor = await User.aggregate([
    { $match: { role: 'student', mentorId: { $in: mentorIds } } },
    { $group: { _id: '$mentorId', studentIds: { $addToSet: '$_id' } } },
  ]);
  const studentsByMentorId = new Map(studentsByMentor.map((item) => [String(item._id), item]));
  const rawAssignedStudentIds = [...new Set(
    mentors
      .flatMap((mentor) => mentor.assignedStudents || [])
      .map((id) => String(id))
      .filter(Boolean)
  )];
  const assignedStudentDocs = await User.find({ role: 'student', _id: { $in: rawAssignedStudentIds } }).select('_id').lean();
  const validAssignedStudentIdSet = new Set(assignedStudentDocs.map((student) => String(student._id)));
  const allRelevantStudentIds = new Set();
  const mentorStudentMap = new Map();

  mentors.forEach((mentor) => {
    const mentorId = String(mentor._id);
    const currentStudentIds = studentsByMentorId.get(mentorId)?.studentIds || [];
    const assignedStudentIds = Array.isArray(mentor.assignedStudents)
      ? mentor.assignedStudents.filter((id) => validAssignedStudentIdSet.has(String(id)))
      : [];
    const mergedAssignedIds = [...new Set([
      ...assignedStudentIds.map((id) => String(id)),
      ...currentStudentIds.map((id) => String(id)),
    ])];
    mentorStudentMap.set(mentorId, mergedAssignedIds);
    mergedAssignedIds.forEach((studentId) => allRelevantStudentIds.add(studentId));
  });

  const [approvedByMentor, approvedByStudent] = await Promise.all([
    Well.aggregate(buildApprovedWellsCountByMentorPipeline(mentorIds)),
    Well.aggregate(buildApprovedWellsCountPipeline([...allRelevantStudentIds])),
  ]);
  const approvedByMentorId = mapApprovedWellsCounts(approvedByMentor);
  const approvedByStudentId = mapApprovedWellsCounts(approvedByStudent);

  const rows = mentors.map((mentor) => {
    const mentorId = String(mentor._id);
    const mergedAssignedIds = mentorStudentMap.get(mentorId) || [];
    const approvedFromAssignedStudents = mergedAssignedIds.reduce(
      (total, studentId) => total + (approvedByStudentId.get(String(studentId)) || 0),
      0
    );
    const approvedByMentorWellId = approvedByMentorId.get(mentorId) || 0;
    const oldApprovedWellsCount = Math.max(approvedByMentorWellId, approvedFromAssignedStudents);

    return {
      name: mentor.name,
      assignedStudentsCount: mergedAssignedIds.length,
      oldApprovedWellsCount,
      newApprovedWellsCount: approvedFromAssignedStudents,
      approvedByMentorWellId,
      changed: oldApprovedWellsCount !== approvedFromAssignedStudents,
    };
  });

  const changed = rows.filter((row) => row.changed);
  console.log(`Mentors checked: ${rows.length}`);
  console.log(`Mentors with count change after fix: ${changed.length}`);
  console.log('\nTop changes (old -> new):');
  changed
    .sort((left, right) => right.oldApprovedWellsCount - left.oldApprovedWellsCount)
    .slice(0, 15)
    .forEach((row) => {
      console.log(`${row.name}: ${row.assignedStudentsCount} students, ${row.oldApprovedWellsCount} -> ${row.newApprovedWellsCount} approved (well.mentorId had ${row.approvedByMentorWellId})`);
    });

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
