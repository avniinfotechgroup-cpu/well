require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { buildApprovedWellsCountPipeline, mapApprovedWellsCounts } = require('../utils/wellQueries');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const approved = await Well.countDocuments({ mentorApprovalStatus: 'approved' });
  const total = await Well.countDocuments({});
  console.log('Wells total:', total, 'approved:', approved);

  const samples = await Well.find({ mentorApprovalStatus: 'approved' }).limit(5).select('studentId mentorId').lean();
  samples.forEach((w) => {
    console.log('sample studentId:', w.studentId, 'type:', typeof w.studentId, 'ctor:', w.studentId?.constructor?.name);
  });

  const student = await User.findOne({ role: 'student' });
  if (student) {
    const oidMatch = await Well.countDocuments({ studentId: student._id, mentorApprovalStatus: 'approved' });
    const strMatch = await Well.countDocuments({ studentId: String(student._id), mentorApprovalStatus: 'approved' });
    console.log('For student', student.email, 'oid match:', oidMatch, 'str match:', strMatch);
  }

  const broken = await User.aggregate([
    { $match: { role: 'student', isActive: true } },
    {
      $lookup: {
        from: 'wells',
        let: { studentId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$studentId', '$$studentId'] } } },
          { $limit: 1 },
        ],
        as: 'wells',
      },
    },
    { $match: { 'wells.0': { $exists: true } } },
    { $count: 'total' },
  ]);

  const fixed = await User.aggregate([
    { $match: { role: 'student', isActive: true } },
    {
      $lookup: {
        from: 'wells',
        let: { studentId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $eq: [{ $toString: '$studentId' }, { $toString: '$$studentId' }],
              },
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

  console.log('Students with wells - broken lookup:', broken[0]?.total || 0, 'fixed lookup:', fixed[0]?.total || 0);

  const mentor = await User.findOne({ role: 'mentor', 'assignedStudents.0': { $exists: true } }).lean();
  if (mentor) {
    const ids = mentor.assignedStudents.map(String);
    const pipeline = buildApprovedWellsCountPipeline(ids);
    const rows = pipeline.length ? await Well.aggregate(pipeline) : [];
    const map = mapApprovedWellsCounts(rows);
    const totalApproved = ids.reduce((sum, id) => sum + (map.get(String(id)) || 0), 0);
    console.log('Mentor', mentor.email, 'assigned:', ids.length, 'approvedWellsCount:', totalApproved, 'rows:', rows);

    for (const sid of ids) {
      const student = await User.findById(sid).select('email name').lean();
      const byMentor = await Well.countDocuments({ mentorId: mentor._id, mentorApprovalStatus: 'approved' });
      const byStudentStr = await Well.countDocuments({ studentId: String(sid), mentorApprovalStatus: 'approved' });
      console.log('  student', student?.email, sid, 'wellsByStudentId:', byStudentStr, 'wellsByMentorId(all):', byMentor);
    }
  }

  const mentorWellCounts = await Well.aggregate([
    { $match: { mentorApprovalStatus: 'approved' } },
    { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
    { $group: { _id: '$mentorIdKey', count: { $sum: 1 } } },
  ]);
  const mentorIds = mentorWellCounts.map((row) => row._id);
  const existingMentors = await User.find({ _id: { $in: mentorIds }, role: 'mentor' }).select('email').lean();
  const existingSet = new Set(existingMentors.map((m) => String(m._id)));
  const sample = mentorWellCounts.filter((row) => existingSet.has(String(row._id))).slice(0, 3);
  console.log('Existing mentors with approved wells sample:', sample.map((row) => ({
    email: existingMentors.find((m) => String(m._id) === String(row._id))?.email,
    mentorId: row._id,
    approvedWells: row.count,
  })));
  if (sample[0]) {
    const mid = sample[0]._id;
    const mentorDoc = await User.findById(mid).lean();
    const assignedIds = Array.from(new Set([
      ...(mentorDoc?.assignedStudents || []).map(String),
      ...(await User.find({ role: 'student', mentorId: mid }).select('_id').lean()).map((s) => String(s._id)),
    ]));
    const pipeline = buildApprovedWellsCountPipeline(assignedIds);
    const rows = pipeline.length ? await Well.aggregate(pipeline) : [];
    const map = mapApprovedWellsCounts(rows);
    const fromStudents = assignedIds.reduce((sum, id) => sum + (map.get(String(id)) || 0), 0);
    const fromMentorIdAgg = await Well.aggregate([
      { $match: { mentorApprovalStatus: 'approved' } },
      { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
      { $match: { mentorIdKey: String(mid) } },
      { $count: 'c' },
    ]);
    console.log('Sample existing mentor', mentorDoc?.email, 'student-based:', fromStudents, 'mentorId-based:', fromMentorIdAgg[0]?.c || 0);
  }

  const studentWithWells = await User.aggregate([
    { $match: { role: 'student', isActive: true } },
    {
      $lookup: {
        from: 'wells',
        let: { studentId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: { $eq: [{ $toString: '$studentId' }, { $toString: '$$studentId' }] },
              mentorApprovalStatus: 'approved',
            },
          },
          { $limit: 1 },
        ],
        as: 'wells',
      },
    },
    { $match: { 'wells.0': { $exists: true } } },
    { $limit: 1 },
    { $project: { email: 1 } },
  ]);
  if (studentWithWells[0]) {
    const sid = studentWithWells[0]._id;
    const pipeline = buildApprovedWellsCountPipeline([String(sid)]);
    const rows = await Well.aggregate(pipeline);
    console.log('Student with approved well', studentWithWells[0].email, 'pipeline rows:', rows);
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
