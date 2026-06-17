require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const student = await User.findOne({ email: 'rajhimanshu227.hr@gmail.com' }).lean();
  const orphanMentorId = String(student?.mentorId || '');
  const mentors = await User.find({
    role: 'mentor',
    $or: [
      { institutionName: /ANUGRAH NARAYAN COLLEGE/i },
      { institutionId: /22310751/i },
      { pid: /22310751/i },
    ],
  }).select('name email institutionId institutionName assignedStudents').lean();

  console.log('Student mentorId (orphan):', orphanMentorId);
  console.log('Current mentors at college:', mentors.map((m) => ({
    id: String(m._id),
    name: m.name,
    email: m.email,
    assignedCount: m.assignedStudents?.length || 0,
  })));

  const allOrphanMentorIds = await Well.aggregate([
    { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
    { $group: { _id: '$mentorIdKey', wells: { $sum: 1 } } },
  ]);
  const mentorIdSet = new Set((await User.find({ role: 'mentor' }).select('_id').lean()).map((m) => String(m._id)));
  const orphans = allOrphanMentorIds.filter((row) => !mentorIdSet.has(String(row._id)));
  console.log('Orphan mentor IDs on wells:', orphans.length);
  console.log('Sample orphans:', orphans.slice(0, 5));

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
