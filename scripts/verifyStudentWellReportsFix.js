require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { USER_ROLES } = require('../utils/constants');
const { buildStudentIdLookupMatch } = require('../utils/wellQueries');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const pipeline = [
    { $match: { role: USER_ROLES.STUDENT, isActive: true } },
    {
      $lookup: {
        from: 'wells',
        let: { studentId: '$_id' },
        pipeline: [
          { $match: buildStudentIdLookupMatch('$$studentId') },
          { $limit: 1 },
        ],
        as: 'wells',
      },
    },
    { $match: { 'wells.0': { $exists: true } } },
    { $count: 'total' },
  ];

  const result = await User.aggregate(pipeline);
  const approvedStudents = await User.aggregate([
    ...pipeline.slice(0, -1),
    {
      $lookup: {
        from: 'wells',
        let: { studentId: '$_id' },
        pipeline: [
          {
            $match: {
              ...buildStudentIdLookupMatch('$$studentId'),
              mentorApprovalStatus: 'approved',
            },
          },
          { $limit: 1 },
        ],
        as: 'wells',
      },
    },
    { $match: { 'wells.0': { $exists: true } } },
    { $count: 'total' },
  ]);

  console.log('Students with wells (fixed lookup):', result[0]?.total || 0);
  console.log('Students with approved wells:', approvedStudents[0]?.total || 0);

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
