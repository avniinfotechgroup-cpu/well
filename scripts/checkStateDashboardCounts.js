require('dotenv').config();
const mongoose = require('mongoose');
const Well = require('../models/Well');
const User = require('../models/User');

const normalizeStateName = (name) => String(name || '')
  .toLowerCase()
  .replace(/[()]/g, ' ')
  .replace(/\but\b/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const countByStatus = (rows) => rows.reduce((acc, row) => {
  const status = String(row._id || 'pending').toLowerCase();
  acc[status] = row.c;
  acc.total += row.c;
  return acc;
}, { total: 0 });

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const [totalWells, statusRows, biharWellStateRows, biharStudentRows] = await Promise.all([
    Well.countDocuments(),
    Well.aggregate([
      {
        $group: {
          _id: '$mentorApprovalStatus',
          c: { $sum: 1 },
        },
      },
    ]),
    Well.aggregate([
      { $match: { state: /bihar/i } },
      {
        $group: {
          _id: '$mentorApprovalStatus',
          c: { $sum: 1 },
        },
      },
    ]),
    User.find({ role: 'student', state: /bihar/i }).select('_id state').lean(),
  ]);

  const biharStudentIds = biharStudentRows.map((student) => String(student._id));
  const biharByStudentStateRows = biharStudentIds.length
    ? await Well.aggregate([
      { $addFields: { studentIdKey: { $toString: '$studentId' } } },
      { $match: { studentIdKey: { $in: biharStudentIds } } },
      {
        $group: {
          _id: '$mentorApprovalStatus',
          c: { $sum: 1 },
        },
      },
    ])
    : [];

  const wellsMissingState = await Well.countDocuments({
    $or: [{ state: null }, { state: '' }, { state: { $exists: false } }],
  });

  const biharStudentsMissingStateOnWell = biharStudentIds.length
    ? await Well.aggregate([
      { $addFields: { studentIdKey: { $toString: '$studentId' } } },
      { $match: { studentIdKey: { $in: biharStudentIds } } },
      {
        $match: {
          $or: [{ state: null }, { state: '' }, { state: { $exists: false } }],
        },
      },
      {
        $group: {
          _id: '$mentorApprovalStatus',
          c: { $sum: 1 },
        },
      },
    ])
    : [];

  const allStatesOnWells = await Well.aggregate([
    {
      $group: {
        _id: { $toLower: { $trim: { input: { $ifNull: ['$state', ''] } } } },
        total: { $sum: 1 },
        approved: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', 'approved'] }, 1, 0],
          },
        },
        pending: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', 'pending'] }, 1, 0],
          },
        },
        rejected: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', 'rejected'] }, 1, 0],
          },
        },
      },
    },
    { $sort: { total: -1 } },
  ]);

  console.log(JSON.stringify({
    totalWells,
    overall: countByStatus(statusRows),
    biharByWellStateField: countByStatus(biharWellStateRows),
    biharByStudentStateField: countByStatus(biharByStudentStateRows),
    biharStudents: biharStudentIds.length,
    wellsMissingStateField: wellsMissingState,
    biharStudentWellsMissingWellState: countByStatus(biharStudentsMissingStateOnWell),
    topStatesOnWells: allStatesOnWells.slice(0, 8).map((row) => ({
      state: row._id || '(blank)',
      total: row.total,
      approved: row.approved,
      pending: row.pending,
      rejected: row.rejected,
    })),
  }, null, 2));

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
