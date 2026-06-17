require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const students = await User.find({ role: 'student' }).select('email aicteProfile profile').lean();
  let hasContact = 0;
  let missingContact = 0;
  const missingSamples = [];

  students.forEach((student) => {
    const contact = String(
      student.aicteProfile?.student_contact
      || student.profile?.phone
      || ''
    ).trim();
    if (contact) hasContact += 1;
    else {
      missingContact += 1;
      if (missingSamples.length < 5) missingSamples.push(student.email);
    }
  });

  console.log('Students with contact:', hasContact, 'missing:', missingContact);
  console.log('Missing samples:', missingSamples);

  const withPhone = await User.findOne({
    role: 'student',
    $or: [
      { 'profile.phone': { $exists: true, $nin: [null, ''] } },
      { 'aicteProfile.student_contact': { $exists: true, $nin: [null, ''] } },
    ],
  }).lean();

  if (withPhone) {
    const pipeline = [
      { $match: { _id: withPhone._id } },
      {
        $project: {
          email: 1,
          phone: {
            $ifNull: [
              '$aicteProfile.student_contact',
              { $ifNull: ['$profile.phone', '$phone'] },
            ],
          },
          student_contact: '$aicteProfile.student_contact',
          profile: 1,
          aicteProfile: 1,
        },
      },
    ];
    const projected = await User.aggregate(pipeline);
    console.log('Sample with contact:', withPhone.email);
    console.log('Raw profile.phone:', withPhone.profile?.phone);
    console.log('Raw aicteProfile.student_contact:', withPhone.aicteProfile?.student_contact);
    console.log('Projected:', projected[0]);
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
