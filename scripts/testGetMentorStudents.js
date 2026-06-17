require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { USER_ROLES } = require('../utils/constants');
const { buildApprovedWellsCountPipeline, mapApprovedWellsCounts } = require('../utils/wellQueries');

async function getMentorStudentsLogic(id) {
  const mentor = await User.findById(id).select('name email institutionId institutionName assignedStudents').lean();
  if (!mentor) throw new Error('Mentor not found');

  const rawAssignedStudentIds = Array.isArray(mentor.assignedStudents)
    ? mentor.assignedStudents.map((studentId) => String(studentId)).filter(Boolean)
    : [];

  const wellLinkedStudentRows = await Well.aggregate([
    { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
    { $match: { mentorIdKey: String(id) } },
    { $group: { _id: { $toString: '$studentId' } } },
  ]);
  const wellLinkedStudentIds = wellLinkedStudentRows
    .map((row) => String(row._id || '').trim())
    .filter(Boolean);
  const relatedStudentIds = [...new Set([
    ...rawAssignedStudentIds,
    ...wellLinkedStudentIds,
  ])];

  const students = await User.find({
    role: USER_ROLES.STUDENT,
    $or: [
      { mentorId: id },
      ...(relatedStudentIds.length ? [{ _id: { $in: relatedStudentIds } }] : []),
    ],
  })
    .select('-password')
    .sort({ createdAt: -1 })
    .lean();

  const studentIds = students.map((student) => String(student._id));
  const [totalWellRows, approvedWellRows] = studentIds.length
    ? await Promise.all([
      Well.aggregate([
        { $addFields: { studentIdKey: { $toString: '$studentId' } } },
        { $match: { studentIdKey: { $in: studentIds } } },
        { $group: { _id: '$studentIdKey', totalWells: { $sum: 1 } } },
      ]),
      Well.aggregate(buildApprovedWellsCountPipeline(studentIds)),
    ])
    : [[], []];

  return {
    mentor: mentor.name,
    students: students.length,
    studentEmails: students.map((s) => s.email),
    totalWellRows: totalWellRows.length,
    approvedWellRows: approvedWellRows.length,
    wellLinkedStudentIds,
  };
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const mentor = await User.findOne({ email: /mayajhaevs16@gmail.com/i }).lean();
  console.log('Mentor id:', mentor?._id, mentor?.name, 'assignedStudents:', mentor?.assignedStudents);

  if (mentor?._id) {
    try {
      console.log(await getMentorStudentsLogic(mentor._id));
    } catch (error) {
      console.error('Logic error:', error.message, error.stack);
    }

    const wellStudentRows = await Well.aggregate([
      { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
      { $match: { mentorIdKey: String(mentor._id) } },
      {
        $group: {
          _id: { $toString: '$studentId' },
          wells: { $sum: 1 },
          approved: {
            $sum: {
              $cond: [{ $eq: ['$mentorApprovalStatus', 'approved'] }, 1, 0],
            },
          },
        },
      },
    ]);
    console.log('Students via wells:', wellStudentRows.length, wellStudentRows.slice(0, 5));
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
