require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const emails = [
    'rajhimanshu227.hr@gmail.com',
    'satyajeetkr29@gmail.com',
    'bholubabu03@gmail.com',
  ];

  for (const email of emails) {
    const student = await User.findOne({ email }).select('name email mentorId assignmentStatus').lean();
    if (!student) {
      console.log('Missing student:', email);
      continue;
    }

    const wells = await Well.aggregate([
      { $addFields: { studentIdKey: { $toString: '$studentId' } } },
      { $match: { studentIdKey: String(student._id) } },
      { $project: { mentorId: 1, mentorApprovalStatus: 1 } },
    ]);

    const mentorIds = [...new Set(wells.map((well) => String(well.mentorId)).filter(Boolean))];
    const mentors = mentorIds.length
      ? await User.find({ _id: { $in: mentorIds } }).select('name email').lean()
      : [];

    console.log(JSON.stringify({
      email,
      name: student.name,
      studentMentorId: student.mentorId ? String(student.mentorId) : null,
      assignmentStatus: student.assignmentStatus,
      wellCount: wells.length,
      wellMentorIds: mentorIds,
      wellMentors: mentors.map((mentor) => ({ id: String(mentor._id), name: mentor.name })),
    }, null, 2));
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
