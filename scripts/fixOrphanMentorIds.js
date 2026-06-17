require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { buildMentorRemap } = require('../utils/orphanUserRemap');

const DRY_RUN = process.argv.includes('--dry-run');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const wellMentorRows = await Well.aggregate([
    { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
    { $group: { _id: '$mentorIdKey', wells: { $sum: 1 } } },
  ]);
  const mentorRemap = await buildMentorRemap(wellMentorRows.map((row) => row._id));

  if (!mentorRemap.size) {
    console.log('No orphan mentor IDs to remap.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Resolved ${mentorRemap.size} orphan mentor ID remap(s) from MongoDB.`);
  mentorRemap.forEach((newId, oldId) => {
    const count = wellMentorRows.find((row) => String(row._id) === oldId)?.wells || 0;
    console.log(`  ${oldId} -> ${newId} (${count} wells)`);
  });

  if (DRY_RUN) {
    const studentCount = await User.countDocuments({
      role: 'student',
      $expr: {
        $in: [{ $toString: '$mentorId' }, [...mentorRemap.keys()]],
      },
    });
    console.log(`[dry-run] Would update wells and ${studentCount} student mentorId record(s).`);
    await mongoose.disconnect();
    return;
  }

  let wellUpdates = 0;
  for (const [oldId, newId] of mentorRemap.entries()) {
    const result = await Well.updateMany(
      { $expr: { $eq: [{ $toString: '$mentorId' }, oldId] } },
      { $set: { mentorId: new mongoose.Types.ObjectId(newId) } }
    );
    wellUpdates += result.modifiedCount;
  }

  let studentUpdates = 0;
  for (const [oldId, newId] of mentorRemap.entries()) {
    const result = await User.updateMany(
      {
        role: 'student',
        $expr: { $eq: [{ $toString: '$mentorId' }, oldId] },
      },
      {
        $set: {
          mentorId: new mongoose.Types.ObjectId(newId),
          assignmentStatus: 'assigned',
        },
      }
    );
    studentUpdates += result.modifiedCount;
  }

  let mentorUpdates = 0;
  for (const [, newId] of mentorRemap.entries()) {
    const linkedStudentIds = await Well.distinct('studentId', {
      $expr: { $eq: [{ $toString: '$mentorId' }, newId] },
    });
    if (!linkedStudentIds.length) continue;

    const mentor = await User.findById(newId).select('assignedStudents').lean();
    const merged = [...new Set([
      ...(mentor?.assignedStudents || []).map(String),
      ...linkedStudentIds.map(String),
    ])].map((id) => new mongoose.Types.ObjectId(id));

    await User.updateOne({ _id: newId }, { $set: { assignedStudents: merged } });
    mentorUpdates += 1;
  }

  console.log(`Updated mentorId on ${wellUpdates} well record(s).`);
  console.log(`Updated mentorId on ${studentUpdates} student record(s).`);
  console.log(`Updated assignedStudents on ${mentorUpdates} mentor record(s).`);

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
