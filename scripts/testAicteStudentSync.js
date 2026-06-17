require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const { fetchStudentByUid, resolveStudentUid } = require('../services/aicteStudentByUidService');

const studentId = process.argv[2] || '6a2e81b';

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const students = await User.find({ role: 'student' })
    .select('name email pinwellUid internshipId aicteProfile')
    .lean();
  const student = students.find((row) => String(row._id).startsWith(studentId));

  if (!student) {
    console.log('Student not found for prefix:', studentId);
    await mongoose.disconnect();
    process.exit(1);
  }

  const uid = resolveStudentUid(student);
  console.log('Student:', student.name, student.email);
  console.log('UID sources:', {
    pinwellUid: student.pinwellUid,
    aicteProfileUid: student.aicteProfile?.student_uid,
    internshipId: student.internshipId,
    resolved: uid,
  });

  try {
    const profile = await fetchStudentByUid(uid);
    console.log('SUCCESS profile:', JSON.stringify(profile, null, 2));
  } catch (error) {
    console.error('FAILED:', error.message);
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
