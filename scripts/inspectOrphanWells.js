require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const approvedAgg = await Well.aggregate([
    { $match: { mentorApprovalStatus: 'approved' } },
    { $addFields: { studentIdKey: { $toString: '$studentId' } } },
    { $group: { _id: '$studentIdKey', approvedWellsCount: { $sum: 1 }, wellIds: { $push: '$_id' } } },
  ]);

  const students = await User.find({ role: 'student' }).select('_id email name').lean();
  const studentIdSet = new Set(students.map((s) => String(s._id)));

  const orphans = approvedAgg.filter((row) => !studentIdSet.has(String(row._id)));
  console.log('Orphan student IDs:', orphans.length);
  for (const row of orphans) {
    const sampleWell = await Well.findOne({ _id: { $in: row.wellIds } })
      .select('wellName address state district studentId mentorId institutionId institutionName')
      .lean();
    console.log(JSON.stringify({
      studentId: row._id,
      approvedWells: row.approvedWellsCount,
      sampleWell,
    }, null, 2));
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
