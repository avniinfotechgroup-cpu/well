const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config();
require('../models/User');

const DUPLICATE_PID = process.argv[2] || 'TEST-DUPLICATE-PID-001';

async function ensurePidIndexAllowsDuplicates(User) {
  const indexes = await User.collection.indexes();
  const pidUniqueIndex = indexes.find((index) => index.key && index.key.pid === 1 && index.unique);

  if (!pidUniqueIndex) {
    return { dropped: false, indexName: null };
  }

  await User.collection.dropIndex(pidUniqueIndex.name);
  return { dropped: true, indexName: pidUniqueIndex.name };
}

async function backupCurrentMentorPids(mentors) {
  const backupDir = path.join(__dirname, '../logs/validation');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const backupFile = path.join(backupDir, `mentor-pid-backup-${Date.now()}.json`);
  const payload = {
    createdAt: new Date().toISOString(),
    totalMentors: mentors.length,
    mentors: mentors.map((mentor) => ({
      _id: String(mentor._id),
      name: mentor.name,
      email: mentor.email,
      pid: mentor.pid || null,
    })),
  };

  fs.writeFileSync(backupFile, JSON.stringify(payload, null, 2));
  return backupFile;
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing in environment');
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });

  const User = mongoose.model('User');
  const mentors = await User.find({ role: 'mentor' }).select('_id name email pid').lean();

  if (mentors.length === 0) {
    console.log('No mentors found. Nothing to update.');
    return;
  }

  const backupFile = await backupCurrentMentorPids(mentors);
  const indexResult = await ensurePidIndexAllowsDuplicates(User);

  const updateResult = await User.updateMany(
    { role: 'mentor' },
    { $set: { pid: DUPLICATE_PID } }
  );

  const verification = await User.aggregate([
    { $match: { role: 'mentor' } },
    { $group: { _id: '$pid', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 5 },
  ]);

  console.log('Duplicate PID setup complete.');
  console.log(`Backup file: ${backupFile}`);
  if (indexResult.dropped) {
    console.log(`Dropped unique PID index: ${indexResult.indexName}`);
  } else {
    console.log('No unique PID index needed dropping.');
  }
  console.log(`Matched mentors: ${updateResult.matchedCount}`);
  console.log(`Modified mentors: ${updateResult.modifiedCount}`);
  console.log('Top PID groups after update:');
  console.log(JSON.stringify(verification, null, 2));
}

main()
  .catch((error) => {
    console.error('Failed to set duplicate mentor PIDs:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
