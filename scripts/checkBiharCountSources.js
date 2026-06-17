require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const {
  buildApprovedWellsCountPipeline,
  mapApprovedWellsCounts,
} = require('../utils/wellQueries');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const mentors = await User.find({ role: 'mentor' }).select('name state assignedStudents').lean();
  const biharMentors = mentors.filter((mentor) => /bihar/i.test(String(mentor.state || '')));
  const mentorIds = mentors.map((mentor) => mentor._id);

  const studentsByMentor = await User.aggregate([
    { $match: { role: 'student', mentorId: { $in: mentorIds } } },
    { $group: { _id: '$mentorId', studentIds: { $addToSet: '$_id' } } },
  ]);
  const studentsByMentorId = new Map(studentsByMentor.map((row) => [String(row._id), row.studentIds || []]));

  let mentorListApprovedTotal = 0;
  const mentorBreakdown = [];

  for (const mentor of mentors) {
    const mentorId = String(mentor._id);
    const assignedFromList = Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.map(String) : [];
    const fromMentorId = (studentsByMentorId.get(mentorId) || []).map(String);
    const merged = [...new Set([...assignedFromList, ...fromMentorId])];
    if (!merged.length) continue;

    const approvedRows = await Well.aggregate(buildApprovedWellsCountPipeline(merged));
    const approvedMap = mapApprovedWellsCounts(approvedRows);
    const approvedTotal = merged.reduce((sum, studentId) => sum + (approvedMap.get(studentId) || 0), 0);
    mentorListApprovedTotal += approvedTotal;

    if (/bihar/i.test(String(mentor.state || '')) && approvedTotal > 0) {
      mentorBreakdown.push({ name: mentor.name, assigned: merged.length, approvedTotal });
    }
  }

  const biharMentorAssignedApproved = mentorBreakdown.reduce((sum, row) => sum + row.approvedTotal, 0);

  const biharMentorRecords = await User.find({ role: 'mentor', state: /bihar/i }).select('_id assignedStudents').lean();
  const biharStudentIds = new Set();
  for (const mentor of biharMentorRecords) {
    (mentor.assignedStudents || []).forEach((id) => biharStudentIds.add(String(id)));
  }
  const biharStudentsByMentorId = await User.find({
    role: 'student',
    mentorId: { $in: biharMentorRecords.map((mentor) => mentor._id) },
  }).select('_id').lean();
  biharStudentsByMentorId.forEach((student) => biharStudentIds.add(String(student._id)));

  const approvedByWellStateForBiharStudents = biharStudentIds.size
    ? await Well.aggregate([
      { $match: { mentorApprovalStatus: 'approved' } },
      { $addFields: { studentIdKey: { $toString: '$studentId' } } },
      { $match: { studentIdKey: { $in: [...biharStudentIds] } } },
      {
        $group: {
          _id: { $toLower: { $trim: { input: { $ifNull: ['$state', ''] } } } },
          c: { $sum: 1 },
        },
      },
    ])
    : [];
  const approvedForBiharStudentsTotal = approvedByWellStateForBiharStudents.reduce((sum, row) => sum + row.c, 0);

  console.log(JSON.stringify({
    biharWellStateApproved: (await Well.countDocuments({ state: /bihar/i, mentorApprovalStatus: 'approved' })),
    mentorListAllStatesApprovedSum: mentorListApprovedTotal,
    biharMentorsByStateField: biharMentors.length,
    biharMentorAssignedApprovedSum: biharMentorAssignedApproved,
    biharMentorBreakdown: mentorBreakdown.sort((a, b) => b.approvedTotal - a.approvedTotal),
    biharMentorStudentCount: biharStudentIds.size,
    approvedByWellStateForBiharMentorStudents: approvedByWellStateForBiharStudents,
    approvedForBiharStudentsTotal,
  }, null, 2));

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
