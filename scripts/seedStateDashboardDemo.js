const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
require('dotenv').config();

const DEMO_WELLS = [
  ['Bihar', 'Patna', '800001', 85.1376, 25.5941, 'approved'],
  ['Jharkhand', 'Ranchi', '834001', 85.3096, 23.3441, 'approved'],
  ['Maharashtra', 'Pune', '411001', 73.8567, 18.5204, 'approved'],
  ['Gujarat', 'Ahmedabad', '380001', 72.5714, 23.0225, 'pending'],
  ['Uttar Pradesh', 'Lucknow', '226001', 80.9462, 26.8467, 'pending'],
  ['Rajasthan', 'Jaipur', '302001', 75.7873, 26.9124, 'rejected'],
  ['Karnataka', 'Bengaluru', '560001', 77.5946, 12.9716, 'approved'],
  ['Tamil Nadu', 'Chennai', '600001', 80.2707, 13.0827, 'rejected'],
  ['West Bengal', 'Kolkata', '700001', 88.3639, 22.5726, 'approved'],
  ['Assam', 'Guwahati', '781001', 91.7362, 26.1445, 'pending'],
];

async function seedStateDashboardDemo() {
  await mongoose.connect(process.env.MONGODB_URI);

  const student = await User.findOne({ role: 'student', isActive: true }).sort({ createdAt: 1 });
  if (!student) throw new Error('No active student found. Create a student before running this seed.');

  let mentor = null;
  if (student.mentorId) {
    mentor = await User.findOne({ _id: student.mentorId, role: 'mentor', isActive: true });
  }
  if (!mentor) {
    mentor = await User.findOne({ role: 'mentor', isActive: true }).sort({ createdAt: 1 });
  }
  if (!mentor) throw new Error('No active mentor found. Create a mentor before running this seed.');

  const profileUpdates = {};
  if (!student.profile?.phone) profileUpdates['profile.phone'] = '9876543210';
  if (!student.city) profileUpdates.city = 'New Delhi';
  if (!student.state) profileUpdates.state = 'Delhi';
  if (!student.institutionName) profileUpdates.institutionName = 'Demo Institute of Technology';
  if (!student.mentorId) profileUpdates.mentorId = mentor._id;
  if (Object.keys(profileUpdates).length > 0) {
    await User.updateOne({ _id: student._id }, { $set: profileUpdates });
  }

  const operations = DEMO_WELLS.map(([state, district, pincode, longitude, latitude, status], index) => {
    const wellName = `DEMO-MAP-${String(index + 1).padStart(2, '0')}-${state.replace(/\s+/g, '-').toUpperCase()}`;
    const now = new Date();
    const statusFields = status === 'approved'
      ? { approvalDate: now, approvedBy: mentor._id }
      : status === 'rejected'
        ? {
            rejectionDate: now,
            rejectedBy: mentor._id,
            mentorRemarks: 'Demo rejection for state dashboard verification',
          }
        : {};

    return {
      updateOne: {
        filter: { wellName },
        update: {
          $set: {
            studentId: student._id,
            mentorId: mentor._id,
            wellName,
            geoLocation: { type: 'Point', coordinates: [longitude, latitude] },
            latitude,
            longitude,
            address: `Demo well near ${district}, ${state}, India`,
            state,
            district,
            urbanArea: district,
            pincode,
            operationalStatus: status === 'rejected' ? 'non-functional' : 'functional',
            depth: 18 + index,
            waterLevel: 7 + (index % 5),
            wellType: ['stepwell', 'dug', 'ring-well', 'open-well', 'artesian'][index % 5],
            primaryUsage: ['domestic', 'irrigation', 'commercial'][index % 3],
            ownership: ['community', 'government', 'private'][index % 3],
            images: [`/well_images/demo-state-${index + 1}.jpg`],
            riskIndicators: status === 'rejected' ? ['Pollution Nearby'] : [],
            communityNotes: `Demo record for ${state} dashboard visualization.`,
            mentorApprovalStatus: status,
            ...statusFields,
          },
          $setOnInsert: { createdAt: new Date(now.getTime() - index * 86400000) },
        },
        upsert: true,
      },
    };
  });

  const result = await Well.bulkWrite(operations);
  const counts = await Well.aggregate([
    { $match: { wellName: /^DEMO-MAP-/ } },
    { $group: { _id: '$mentorApprovalStatus', count: { $sum: 1 } } },
  ]);
  const stateRows = await Well.find({ wellName: /^DEMO-MAP-/ })
    .select('state mentorApprovalStatus')
    .sort({ state: 1 })
    .lean();

  console.log(`Student: ${student.name} (${student.email})`);
  console.log(`Mentor: ${mentor.name} (${mentor.email})`);
  console.log(`Demo wells inserted: ${result.upsertedCount}, updated: ${result.modifiedCount}`);
  console.log('Demo status counts:', Object.fromEntries(counts.map((row) => [row._id, row.count])));
  console.log('Demo state rows:', stateRows.map((row) => `${row.state}:${row.mentorApprovalStatus}`).join(', '));
}

seedStateDashboardDemo()
  .catch((error) => {
    console.error('State dashboard demo seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
