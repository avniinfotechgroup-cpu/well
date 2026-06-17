require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { buildMentorRemap } = require('../utils/orphanUserRemap');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  const wellMentorRows = await Well.aggregate([
    { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
    { $group: { _id: '$mentorIdKey', wells: { $sum: 1 } } },
  ]);
  const mentorIds = new Set(
    (await User.find({ role: 'mentor' }).select('_id').lean()).map((mentor) => String(mentor._id))
  );

  const orphanMentorRows = wellMentorRows.filter((row) => !mentorIds.has(String(row._id)));
  const mentorRemap = await buildMentorRemap(wellMentorRows.map((row) => row._id));

  console.log('Orphan mentor IDs on wells:', orphanMentorRows.length);
  console.log('Resolvable remaps from MongoDB:', mentorRemap.size);
  mentorRemap.forEach((newId, oldId) => {
    const wells = orphanMentorRows.find((row) => row._id === oldId)?.wells || 0;
    console.log(`  ${oldId} -> ${newId} (${wells} wells)`);
  });

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
