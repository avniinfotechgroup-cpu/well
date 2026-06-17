require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { buildMentorRemap, buildStudentRemap } = require('../utils/orphanUserRemap');

const DRY_RUN = process.argv.includes('--dry-run');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const users = await User.find({ role: { $in: ['student', 'mentor'] } })
    .select('_id email role assignedStudents mentorId')
    .lean();
  const studentIdSet = new Set(
    users.filter((user) => user.role === 'student').map((student) => String(student._id))
  );

  const approvedAgg = await Well.aggregate([
    { $match: { mentorApprovalStatus: 'approved' } },
    { $addFields: { studentIdKey: { $toString: '$studentId' } } },
    { $group: { _id: '$studentIdKey', count: { $sum: 1 } } },
  ]);

  const orphans = approvedAgg.filter((row) => !studentIdSet.has(String(row._id)));
  if (!orphans.length) {
    console.log('No orphan approved wells found.');
    await mongoose.disconnect();
    return;
  }

  console.log(
    `Found ${orphans.length} orphan student ID(s) affecting ${orphans.reduce((total, row) => total + row.count, 0)} approved wells.`
  );

  const studentRemap = await buildStudentRemap(orphans.map((row) => row._id));
  studentRemap.forEach((newId, oldId) => {
    const count = orphans.find((row) => String(row._id) === oldId)?.count || 0;
    console.log(`  Remap student ${oldId} -> ${newId} (${count} approved wells)`);
  });

  if (!studentRemap.size) {
    console.log('No student remaps resolved from MongoDB.');
    await mongoose.disconnect();
    return;
  }

  const orphanWellFilter = {
    mentorApprovalStatus: 'approved',
    $expr: {
      $in: [{ $toString: '$studentId' }, [...studentRemap.keys()]],
    },
  };

  const orphanWells = await Well.find(orphanWellFilter).select('studentId mentorId').lean();
  const mentorRemap = await buildMentorRemap(orphanWells.map((well) => well.mentorId));
  mentorRemap.forEach((newId, oldId) => {
    console.log(`  Remap mentor ${oldId} -> ${newId} on orphan wells`);
  });

  if (DRY_RUN) {
    console.log(`[dry-run] Would update studentId on ${orphanWells.length} wells`);
    console.log(`[dry-run] Would update mentorId on ${orphanWells.filter((well) => mentorRemap.has(String(well.mentorId))).length} wells`);
    await mongoose.disconnect();
    return;
  }

  let wellsStudentUpdates = 0;
  let wellsMentorUpdates = 0;

  for (const [oldId, newId] of studentRemap.entries()) {
    const result = await Well.updateMany(
      {
        mentorApprovalStatus: 'approved',
        $expr: { $eq: [{ $toString: '$studentId' }, oldId] },
      },
      { $set: { studentId: new mongoose.Types.ObjectId(newId) } }
    );
    wellsStudentUpdates += result.modifiedCount;
  }

  for (const well of orphanWells) {
    const oldMentorId = String(well.mentorId || '');
    const newMentorId = mentorRemap.get(oldMentorId);
    if (!newMentorId) continue;
    await Well.updateOne(
      { _id: well._id },
      { $set: { mentorId: new mongoose.Types.ObjectId(newMentorId) } }
    );
    wellsMentorUpdates += 1;
  }

  let mentorsUpdated = 0;
  for (const user of users) {
    if (user.role !== 'mentor' || !Array.isArray(user.assignedStudents)) continue;
    const assigned = user.assignedStudents.map(String);
    let changed = false;
    const updated = assigned.map((id) => {
      if (studentRemap.has(id)) {
        changed = true;
        return studentRemap.get(id);
      }
      return id;
    });
    if (!changed) continue;
    const unique = [...new Set(updated)].map((id) => new mongoose.Types.ObjectId(id));
    await User.updateOne({ _id: user._id }, { $set: { assignedStudents: unique } });
    mentorsUpdated += 1;
  }

  let studentsUpdated = 0;
  for (const [, newId] of studentRemap.entries()) {
    const doc = await User.findById(newId).select('mentorId').lean();
    if (!doc?.mentorId) continue;
    const oldMentor = String(doc.mentorId);
    if (!mentorRemap.has(oldMentor)) continue;
    await User.updateOne(
      { _id: newId },
      { $set: { mentorId: new mongoose.Types.ObjectId(mentorRemap.get(oldMentor)) } }
    );
    studentsUpdated += 1;
  }

  console.log(`Updated studentId on ${wellsStudentUpdates} well record(s).`);
  console.log(`Updated mentorId on ${wellsMentorUpdates} well record(s).`);
  console.log(`Updated assignedStudents on ${mentorsUpdated} mentor(s).`);
  console.log(`Updated mentorId on ${studentsUpdated} student(s).`);

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
