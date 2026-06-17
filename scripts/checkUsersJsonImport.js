require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const User = require('../models/User');

const JSON_PATH = process.argv[2];

(async () => {
  if (!JSON_PATH) {
    console.error('Usage: node scripts/checkUsersJsonImport.js <path-to-users.json>');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const resolvedPath = require('path').resolve(process.cwd(), JSON_PATH);
  const data = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
  const users = Array.isArray(data) ? data : data.docs || [];

  const emailCounts = new Map();
  users.forEach((doc) => {
    const email = String(doc.email || '').trim().toLowerCase();
    if (!email) return;
    emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
  });

  const fileDuplicates = [...emailCounts.entries()].filter(([, count]) => count > 1);
  const emails = [...emailCounts.keys()];
  const existing = await User.find({ email: { $in: emails } }).select('email name role').lean();
  const existingSet = new Set(existing.map((user) => String(user.email).toLowerCase()));

  console.log(`File: ${resolvedPath}`);
  console.log(`Records in file: ${users.length}`);
  console.log(`Unique emails in file: ${emails.length}`);
  console.log(`Duplicate emails inside file: ${fileDuplicates.length}`);
  if (fileDuplicates.length) {
    console.log('Sample in-file duplicates:', fileDuplicates.slice(0, 10));
  }
  console.log(`Already present in database: ${existing.length}`);
  console.log(`New records that can insert cleanly: ${emails.length - existing.length}`);
  if (existing.length) {
    console.log('Sample already in DB:', existing.slice(0, 10));
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
