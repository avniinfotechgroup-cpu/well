require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { USER_ROLES } = require('../utils/constants');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const mentorIds = new Set(
    (await User.find({ role: USER_ROLES.MENTOR }).select('_id').lean()).map((m) => String(m._id))
  );

  const biharStudents = await User.find({
    role: USER_ROLES.STUDENT,
    $or: [
      { state: /^bihar$/i },
      { 'aicteProfile.student_state': /^bihar$/i },
    ],
  }).select('name email mentorId assignmentStatus').lean();

  let validMentor = 0;
  let orphanMentor = 0;
  let noMentor = 0;

  for (const student of biharStudents) {
    const mid = student.mentorId ? String(student.mentorId) : '';
    if (!mid) noMentor += 1;
    else if (mentorIds.has(mid)) validMentor += 1;
    else orphanMentor += 1;
  }

  console.log('Bihar students:', biharStudents.length);
  console.log({ validMentor, orphanMentor, noMentor });

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
